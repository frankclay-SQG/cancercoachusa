const { clientIp, rateLimit } = require("./lib/security");

function sendJson(response, statusCode, payload) {
  response.statusCode = statusCode;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "no-store");
  response.end(JSON.stringify(payload));
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const LIMITS = { name: 120, firstName: 60, lastName: 60, attendance: 60, email: 254, phone: 32, role: 80, pillar: 80, preferredChannel: 40, message: 4000 };

function clean(value, max) {
  return String(value ?? "").trim().slice(0, max);
}

function badRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

const FORM_TYPES = {
  intake: {
    label: "Website intake",
    source: "website_intake",
    subject: "New inquiry",
    task: "website intake",
  },
  meetup: {
    label: "Meetup registration",
    source: "meetup_registration",
    subject: "New meetup registration",
    task: "welcome to the meetup group",
  },
};

function splitName(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { firstName: parts[0] || "", lastName: "" };
  }
  return { firstName: parts.slice(0, -1).join(" "), lastName: parts.at(-1) };
}

// Choosing email as a contact method (or opting in to updates) is permission to
// reply by email. It is not a newsletter opt-in, which only the checkbox sets.
function canContactByEmail({ preferredChannel, emailOptIn }) {
  return emailOptIn || /email/i.test(preferredChannel || "");
}

function intakeNoteBody(payload) {
  if (payload.formType === "meetup") {
    return [
      `Submitted: ${payload.submittedAt}`,
      `Form: Meetup group registration`,
      `First name: ${payload.firstName}`,
      `Last name: ${payload.lastName}`,
      `Email: ${payload.email}`,
      `Mobile phone: ${payload.phone || "Not provided"}`,
      `I am: ${payload.role || "Not provided"}`,
      `How they'd like to join: ${payload.attendance || "Not provided"}`,
      `Preferred contact method: ${payload.preferredChannel || "Not provided"}`,
      `OK to contact by email: ${canContactByEmail(payload) ? "Yes" : "No"}`,
      `Email updates (newsletter) opt-in: ${payload.emailOptIn ? "Yes" : "No"}`,
      `Text message opt-in: ${payload.smsOptIn ? "Yes" : "No"}`,
      `Source page: ${payload.pageUrl || "Not provided"}`,
      "",
      "Consent text shown at submission:",
      payload.consentText || "Not provided",
      "",
      "Anything they'd like the group to know:",
      payload.message || "Nothing added",
    ].join("\n");
  }

  return [
    `Submitted: ${payload.submittedAt}`,
    `Name: ${payload.name}`,
    `Email: ${payload.email}`,
    `Mobile phone: ${payload.phone || "Not provided"}`,
    `I am: ${payload.role || "Not provided"}`,
    `Primary interest: ${payload.pillar || "Not provided"}`,
    `Preferred contact method: ${payload.preferredChannel || "Not provided"}`,
    `OK to contact by email: ${canContactByEmail(payload) ? "Yes" : "No"}`,
    `Email updates (newsletter) opt-in: ${payload.emailOptIn ? "Yes" : "No"}`,
    `Text message opt-in: ${payload.smsOptIn ? "Yes" : "No"}`,
    `Source page: ${payload.pageUrl || "Not provided"}`,
    "",
    "Consent text shown at submission:",
    payload.consentText || "Not provided",
    "",
    "What kind of support would help most:",
    payload.message,
  ].join("\n");
}

const HUBSPOT_API = "https://api.hubapi.com";

// HubSpot association type IDs (HubSpot-defined): note -> contact, task -> contact.
const NOTE_TO_CONTACT = 202;
const TASK_TO_CONTACT = 204;

async function hubspotRequest(path, { method = "GET", body } = {}) {
  const token = process.env.HUBSPOT_PRIVATE_APP_TOKEN;
  if (!token) {
    const error = new Error("Missing HUBSPOT_PRIVATE_APP_TOKEN");
    error.statusCode = 500;
    throw error;
  }

  const result = await fetch(`${HUBSPOT_API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await result.json().catch(() => ({}));

  if (!result.ok) {
    const error = new Error(data.message || `HubSpot request failed (${result.status})`);
    error.statusCode = result.status;
    error.details = data;
    throw error;
  }

  return data;
}

// Create or update the contact, matched by email so repeat visitors don't
// become duplicates. Returns the HubSpot contact ID.
async function upsertContact({ name, email, phone, firstName: givenFirst, lastName: givenLast }) {
  const split = splitName(name);
  const firstName = givenFirst || split.firstName;
  const lastName = givenFirst ? givenLast : split.lastName;
  const properties = { email, firstname: firstName, lastname: lastName };
  if (phone) properties.mobilephone = phone;

  const data = await hubspotRequest("/crm/v3/objects/contacts/batch/upsert", {
    method: "POST",
    body: { inputs: [{ id: email, idProperty: "email", properties }] },
  });
  const contactId = data.results && data.results[0] && data.results[0].id;
  if (!contactId) {
    const error = new Error("HubSpot upsert returned no contact ID");
    error.details = data;
    throw error;
  }
  return contactId;
}

// Note bodies are HTML in HubSpot; escape visitor input and keep line breaks.
function toNoteHtml(text) {
  const escaped = String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
  return escaped.split("\n").join("<br>");
}

// Non-essential steps: if one fails, the person and note are already saved,
// so log it and carry on rather than telling the visitor it failed.
async function bestEffort(label, task) {
  try {
    await task();
  } catch (error) {
    console.error(`[contact] ${label} failed`, error.message, error.details ? JSON.stringify(error.details) : "");
  }
}

async function saveToHubSpot(intake) {
  const { name, preferredChannel, submittedAt } = intake;
  const form = FORM_TYPES[intake.formType];
  const contactId = await upsertContact(intake);

  await hubspotRequest("/crm/v3/objects/notes", {
    method: "POST",
    body: {
      properties: {
        hs_timestamp: submittedAt,
        hs_note_body: `<strong>${form.label} – ${submittedAt.slice(0, 10)}</strong><br><br>${toNoteHtml(intakeNoteBody(intake))}`,
      },
      associations: [
        { to: { id: contactId }, types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: NOTE_TO_CONTACT }] },
      ],
    },
  });

  // Record consent and which form they used so Dani can filter on them.
  // Only a "yes" is written, so a later form left unchecked never erases an
  // earlier opt-in, and form_source keeps every form the person has used.
  // Needs contact properties email_opt_in, text_opt_in (single checkbox) and
  // form_source (multiple checkboxes); if they are missing, the note above
  // still has the answers.
  await bestEffort("Saving opt-ins and form source", async () => {
    const current = await hubspotRequest(`/crm/v3/objects/contacts/${contactId}?properties=form_source`);
    const sources = new Set(String((current.properties && current.properties.form_source) || "").split(";").filter(Boolean));
    sources.add(form.source);
    const properties = { form_source: [...sources].join(";") };
    if (intake.emailOptIn) properties.email_opt_in = "true";
    if (intake.smsOptIn) properties.text_opt_in = "true";
    await hubspotRequest(`/crm/v3/objects/contacts/${contactId}`, { method: "PATCH", body: { properties } });
  });

  await bestEffort("Creating follow-up task", () => {
    const properties = {
      hs_timestamp: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      hs_task_subject: `Follow up with ${name} (${preferredChannel}) – ${form.task}`,
      hs_task_body: `${form.label} submitted on cancercoachusa.com. See the note on this contact for their answers.`,
      hs_task_status: "NOT_STARTED",
      hs_task_priority: "MEDIUM",
      hs_task_type: "TODO",
    };
    // Assign to Dani (Danielle Clay, HubSpot owner 88599841) unless overridden.
    properties.hubspot_owner_id = process.env.HUBSPOT_TASK_OWNER_ID || "88599841";
    return hubspotRequest("/crm/v3/objects/tasks", {
      method: "POST",
      body: {
        properties,
        associations: [
          { to: { id: contactId }, types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: TASK_TO_CONTACT }] },
        ],
      },
    });
  });
}

// Strip line breaks so visitor input can't add email headers.
function oneLine(value, max = 120) {
  return String(value || "").replace(/[\r\n]+/g, " ").trim().slice(0, max);
}

// Emails Danielle about each inquiry through her Google account, using an
// app password. Returns true if Gmail accepted the message.
async function sendInquiryAlert(intake, { savedToCrm }) {
  const user = process.env.ALERT_GMAIL_USER;
  const pass = process.env.ALERT_GMAIL_APP_PASSWORD;
  if (!user || !pass) {
    console.error("[contact] Email alert skipped: ALERT_GMAIL_USER or ALERT_GMAIL_APP_PASSWORD is not set");
    return false;
  }

  const to = process.env.ALERT_EMAIL_TO || user;
  const name = oneLine(intake.name);
  const form = FORM_TYPES[intake.formType];
  const crmLine = savedToCrm
    ? "Saved in HubSpot: the contact, a note with these answers, their opt-ins and form, and a follow-up task due tomorrow."
    : "NOT saved in HubSpot (it was unavailable). Add this person to HubSpot by hand.";

  try {
    const nodemailer = require("nodemailer");
    const transport = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user, pass: pass.replace(/\s+/g, "") },
    });

    await transport.sendMail({
      from: { name: "Cancer Coach USA Website", address: user },
      to,
      replyTo: { name, address: intake.email },
      subject: `${form.subject}: ${name}`,
      text: [
        `${name} just submitted the ${intake.formType === "meetup" ? "meetup registration" : "intake"} form on cancercoachusa.com.`,
        "Reply to this email to answer them directly.",
        "",
        intakeNoteBody(intake),
        "",
        crmLine,
      ].join("\n"),
    });
    return true;
  } catch (error) {
    console.error("[contact] Email alert failed", error.message);
    return false;
  }
}

module.exports = async function handler(request, response) {
  if (request.method !== "POST") {
    sendJson(response, 405, { error: "Method not allowed" });
    return;
  }

  try {
    const payload = typeof request.body === "string" ? JSON.parse(request.body) : request.body || {};

    // Spam traps: a hidden field real visitors never fill in, and a minimum
    // time on the page. Bots get a normal-looking success so they move on.
    const elapsedMs = Number(payload.formElapsedMs);
    if (payload.website || (Number.isFinite(elapsedMs) && elapsedMs < 2500)) {
      sendJson(response, 200, { ok: true });
      return;
    }

    const formType = payload.formType === "meetup" ? "meetup" : "intake";
    const firstName = clean(payload.firstName, LIMITS.firstName);
    const lastName = clean(payload.lastName, LIMITS.lastName);
    const name = formType === "meetup" ? `${firstName} ${lastName}`.trim() : clean(payload.name, LIMITS.name);
    const attendance = clean(payload.attendance, LIMITS.attendance);
    const email = clean(payload.email, LIMITS.email).toLowerCase();
    const phone = clean(payload.phone, LIMITS.phone);
    const role = clean(payload.role, LIMITS.role);
    const pillar = clean(payload.pillar, LIMITS.pillar);
    const preferredChannel = clean(payload.preferredChannel, LIMITS.preferredChannel);
    const message = clean(payload.message, LIMITS.message);
    const emailOptIn = payload.emailOptIn === true;
    const smsOptIn = payload.smsOptIn === true;
    const pageUrl = clean(payload.pageUrl, 500);
    const consentText = clean(payload.consentText, 1000);

    if (formType === "meetup") {
      if (!firstName || !lastName || !email || !role || !attendance || !preferredChannel) {
        throw badRequest("First name, last name, email, who you are, how you'd like to join, and preferred contact method are required.");
      }
    } else if (!name || !email || !preferredChannel || !message) {
      throw badRequest("Name, email, preferred contact method, and message are required.");
    }

    if (!EMAIL_PATTERN.test(email)) {
      throw badRequest("Please enter a valid email address.");
    }

    // Phone is only required when the visitor asked to be texted.
    const wantsSms = smsOptIn || preferredChannel.includes("SMS");
    if ((wantsSms || phone) && phone.replace(/\D/g, "").length < 10) {
      throw badRequest(wantsSms
        ? "Please enter your mobile phone number so we can text you."
        : "Please enter a valid mobile phone number.");
    }

    // Count only well-formed submissions, so visitors fixing a typo aren't blocked.
    rateLimit(`contact:${clientIp(request)}`, {
      limit: 5,
      windowMs: 60 * 60 * 1000,
      message: "We've received several requests from you already. Please try again in an hour or email support@cancercoachusa.com.",
    });

    const submittedAt = new Date().toISOString();
    const intake = {
      formType,
      name,
      firstName,
      lastName,
      attendance,
      email,
      phone,
      role,
      pillar,
      preferredChannel,
      emailOptIn,
      smsOptIn,
      message,
      pageUrl,
      consentText,
      submittedAt,
    };

    // Save to HubSpot and email the alert independently: if either one fails,
    // the other still captures the inquiry, so nobody is lost.
    let savedToCrm = false;
    try {
      await saveToHubSpot(intake);
      savedToCrm = true;
    } catch (error) {
      console.error("[contact] Saving to HubSpot failed", error.message, error.details ? JSON.stringify(error.details) : "");
    }

    const alerted = await sendInquiryAlert(intake, { savedToCrm });

    if (!savedToCrm && !alerted) {
      const error = new Error("Neither HubSpot nor the email alert accepted the inquiry");
      error.statusCode = 502;
      throw error;
    }

    sendJson(response, 200, { ok: true });
  } catch (caught) {
    const error = caught instanceof SyntaxError ? badRequest("The form data could not be read.") : caught;
    const isVisitorError = error.statusCode === 400 && !error.details || error.statusCode === 429;
    if (!isVisitorError) {
      // CRM error details stay in the server logs, never in the browser.
      console.error("[contact]", error.message, error.details ? JSON.stringify(error.details) : "");
    }
    if (error.retryAfterSeconds) {
      response.setHeader("Retry-After", String(error.retryAfterSeconds));
    }
    sendJson(response, isVisitorError ? error.statusCode : 502, {
      error: isVisitorError ? error.message : "We could not send your request right now.",
    });
  }
};
