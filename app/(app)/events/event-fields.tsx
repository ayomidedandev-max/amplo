import { GOALS } from "@/lib/hype";

/** Name, date, time, venue and description: shared by "New event" and "Edit event". */
export function EventFields({
  defaults,
  minDate,
}: {
  defaults?: {
    name: string;
    date: string;
    time: string;
    venue: string;
    description: string;
    audience?: string;
    goal?: string;
    vibe?: string;
    assets?: string;
  };
  minDate: string;
}) {
  return (
    <>
      <label className="field">
        <span>Event name</span>
        <input
          name="name"
          required
          maxLength={120}
          defaultValue={defaults?.name}
          placeholder="e.g. Product launch party"
        />
      </label>
      <div className="row-start" style={{ gap: 12 }}>
        <label className="field" style={{ flex: "1 1 160px" }}>
          <span>Date</span>
          <input type="date" name="date" required min={minDate} defaultValue={defaults?.date} />
        </label>
        <label className="field" style={{ flex: "1 1 120px" }}>
          <span>Starts at</span>
          <input type="time" name="time" required defaultValue={defaults?.time ?? "16:00"} step={300} />
        </label>
      </div>
      <label className="field">
        <span>
          Venue <span className="hint">Optional</span>
        </span>
        <input
          name="venue"
          maxLength={160}
          defaultValue={defaults?.venue}
          placeholder="e.g. Eko Hotel, Victoria Island"
        />
      </label>
      <label className="field">
        <span>
          What&apos;s it about? <span className="hint">Optional · goes into the announcement</span>
        </span>
        <textarea name="description" maxLength={500} rows={3} defaultValue={defaults?.description} />
      </label>
      <details
        className="hype-details"
        open={!!(defaults?.audience || defaults?.goal || defaults?.vibe || defaults?.assets)}
      >
        <summary>
          Help Campaign Studio+ plan your content <span className="hint">Optional</span>
        </summary>
        <div className="stack" style={{ marginTop: 12 }}>
          <label className="field">
            <span>Who is it for?</span>
            <input
              name="audience"
              maxLength={200}
              defaultValue={defaults?.audience}
              placeholder="e.g. Final-year law students and young lawyers in Lagos"
            />
          </label>
          <label className="field">
            <span>Main goal</span>
            <select name="goal" defaultValue={defaults?.goal ?? ""}>
              <option value="">Choose one</option>
              {GOALS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Vibe</span>
            <input
              name="vibe"
              maxLength={120}
              defaultValue={defaults?.vibe}
              placeholder="e.g. Fun and youthful, formal, faith-based"
            />
          </label>
          <label className="field">
            <span>What do you have to work with?</span>
            <textarea
              name="assets"
              maxLength={500}
              rows={3}
              defaultValue={defaults?.assets}
              placeholder="e.g. Two guest speakers, a sponsor (Access Bank), photos from last year, a small budget for a video shoot"
            />
          </label>
        </div>
      </details>
    </>
  );
}
