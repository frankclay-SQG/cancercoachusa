// Date helpers for the post buttons. Everything Dani sees is Eastern time.
const ZONE = "America/New_York";

/** ISO time -> "YYYY-MM-DDTHH:mm" in Eastern time, for the date picker. */
export function isoToEastern(iso) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date(iso)).map((part) => [part.type, part.value])
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** "YYYY-MM-DDTHH:mm" in Eastern time -> ISO time, or null if it isn't a date. */
export function easternToIso(local) {
  const wanted = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(local) ? Date.parse(`${local}:00Z`) : NaN;
  if (Number.isNaN(wanted)) return null;
  // Apply the zone offset twice so dates next to a clock change come out right.
  let guess = wanted;
  for (let i = 0; i < 2; i += 1) {
    guess += wanted - Date.parse(`${isoToEastern(new Date(guess).toISOString())}:00Z`);
  }
  return new Date(guess).toISOString();
}

/** The next Tuesday or Friday at 9:00 AM Eastern, the blog's usual days. */
export function nextBlogSlot(now = new Date()) {
  const today = isoToEastern(now.toISOString()).slice(0, 10);
  for (let add = 0; add < 8; add += 1) {
    const day = new Date(`${today}T12:00:00Z`);
    day.setUTCDate(day.getUTCDate() + add);
    if (![2, 5].includes(day.getUTCDay())) continue;
    const local = `${day.toISOString().slice(0, 10)}T09:00`;
    if (new Date(easternToIso(local)) > now) return local;
  }
  return "";
}

/** "Fri, Jul 2, 9:00 AM", with the year added when it isn't this year. */
export function easternLabel(iso, now = new Date()) {
  const sameYear = isoToEastern(iso).slice(0, 4) === isoToEastern(now.toISOString()).slice(0, 4);
  return new Date(iso).toLocaleString("en-US", {
    timeZone: ZONE, weekday: "short", month: "short", day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }), hour: "numeric", minute: "2-digit",
  });
}
