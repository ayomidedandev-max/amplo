import { DateInput } from "@/components/date-input";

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
      <div className="date-time-row">
        <label className="field">
          <span>Date</span>
          <DateInput name="date" required min={minDate} defaultValue={defaults?.date} />
        </label>
        <label className="field">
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
          What&apos;s it about? <span className="hint">Optional</span>
        </span>
        <textarea name="description" maxLength={500} rows={3} defaultValue={defaults?.description} />
      </label>
    </>
  );
}
