import { APP_NAME } from "@/lib/brand";
export const metadata = { title: "Data deletion" };

export default function DataDeletion() {
  return (
    <main className="legal">
      <h1>Delete your data</h1>
      <div className="card stack">
        <p>To remove everything {APP_NAME} holds about your Instagram account or Facebook Page:</p>
        <ol>
          <li>
            In {APP_NAME}, go to <strong>Settings</strong> and click <strong>Disconnect</strong> next to the account.
            This deletes the stored access token immediately.
          </li>
          <li>On Instagram, go to Settings → Website permissions → Apps and websites, and remove {APP_NAME}.</li>
          <li>On Facebook, go to Settings → Business integrations, and remove {APP_NAME}.</li>
        </ol>
        <p>{APP_NAME} keeps no other copy of your account data.</p>
      </div>
    </main>
  );
}
