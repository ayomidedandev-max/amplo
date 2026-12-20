import { localParts } from "@/lib/local-time";
import { requireWorkspace } from "@/lib/workspace";
import { NewEventForm } from "./event-form";

export const metadata = { title: "New event" };
export const maxDuration = 60;

export default async function NewEvent() {
  const { org } = await requireWorkspace();
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>New event</h1>
          <p className="muted">Add your event, then plan its posts your way.</p>
        </div>
      </header>
      <NewEventForm minDate={localParts(new Date(), org.timezone).date} />
    </div>
  );
}
