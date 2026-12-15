/** A small calendar-style badge: month and day, or the flyer if there is one. */
export function EventThumb({
  startsAt,
  timeZone,
  flyerUrl,
}: {
  startsAt: string;
  timeZone: string;
  flyerUrl?: string | null;
}) {
  if (flyerUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="event-thumb" src={flyerUrl} alt="" />;
  }
  const d = new Date(startsAt);
  return (
    <span className="event-thumb" aria-hidden="true">
      <span>
        {d.toLocaleDateString("en-GB", { month: "short", timeZone }).toUpperCase()}
        <b>{d.toLocaleDateString("en-GB", { day: "numeric", timeZone })}</b>
      </span>
    </span>
  );
}
