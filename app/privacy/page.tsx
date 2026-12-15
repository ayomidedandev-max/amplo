import { APP_NAME } from "@/lib/brand";
export const metadata = { title: "Privacy policy" };

export default function Privacy() {
  return (
    <main className="legal">
      <h1>Privacy policy</h1>
      <p className="muted">Draft for testing. A full policy will replace this before public launch.</p>
      <div className="card stack">
        <p>
          {APP_NAME} lets student associations publish content to their own social media accounts. When you connect an
          Instagram account, {APP_NAME} receives an access token from Meta and the account&apos;s ID and username.{" "}
          {APP_NAME}
          uses these only to publish the posts you ask it to publish.
        </p>
        <p>
          {APP_NAME} does not sell your data or share it with third parties. You can disconnect at any time, which
          deletes the stored token, and you can remove {APP_NAME}&apos;s access from your Instagram settings.
        </p>
        <p>Questions: contact the {APP_NAME} team.</p>
      </div>
    </main>
  );
}
