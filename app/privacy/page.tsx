import { APP_NAME } from "@/lib/brand";
export const metadata = { title: "Privacy policy" };

export default function Privacy() {
  return (
    <main className="legal">
      <h1>Privacy policy</h1>
      <p className="muted">Draft for testing. A full policy will replace this before public launch.</p>
      <div className="card stack">
        <p>
          {APP_NAME} lets organizations publish content to their own social media accounts. When you connect an
          Instagram account or Facebook Page, {APP_NAME} receives an access token from Meta and the account&apos;s ID,
          name and profile picture. {APP_NAME} uses these to show the account, publish the posts you ask it to publish,
          and check whether those posts are still up.
        </p>
        <p>
          {APP_NAME} does not sell your data or share it with third parties. You can disconnect at any time, which
          deletes the stored token, and you can remove {APP_NAME}&apos;s access from your Instagram or Facebook
          settings.
        </p>
        <p>
          If you ask for early access on our website, we keep your email address, your organization&apos;s name if you
          give it, and the platforms you pick. We only use them to contact you about {APP_NAME}, and we delete them if
          you ask.
        </p>
        <p>Questions: contact the {APP_NAME} team.</p>
      </div>
    </main>
  );
}
