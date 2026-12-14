export const metadata = { title: "Data deletion · Stack" };

export default function DataDeletion() {
  return (
    <main>
      <h1>Delete your data</h1>
      <div className="card">
        <p>To remove everything Stack holds about your Instagram account:</p>
        <ol>
          <li>Click <strong>Disconnect</strong> in Stack. This deletes the stored access token immediately.</li>
          <li>
            On Instagram, go to Settings → Website permissions → Apps and websites, and remove Stack.
          </li>
        </ol>
        <p>Stack keeps no other copy of your account data.</p>
      </div>
    </main>
  );
}
