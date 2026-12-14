import { APP_NAME } from "@/lib/brand";

export const metadata = { title: "Terms of service" };

export default function Terms() {
  return (
    <main className="legal">
      <h1>Terms of service</h1>
      <p className="muted">Draft for the pilot. Full terms will replace this before public launch.</p>
      <div className="card stack">
        <p>
          {APP_NAME} helps organizations plan, schedule and publish posts to their own social media accounts. By using{" "}
          {APP_NAME}, you agree to these terms.
        </p>
        <p>
          <b>Your accounts and content.</b> You must have the right to manage every social media account you connect,
          and the right to publish everything you post through {APP_NAME}. You remain responsible for your content and
          for following each platform&apos;s rules.
        </p>
        <p>
          <b>Acceptable use.</b> Don&apos;t use {APP_NAME} to post spam, illegal content, or content that infringes
          other people&apos;s rights, and don&apos;t try to break or misuse the service.
        </p>
        <p>
          <b>The service.</b> {APP_NAME} is provided as-is during the pilot. We work to publish posts on time, but
          platforms can reject or delay posts, so we can&apos;t guarantee every post goes out. We may change or pause
          features while we improve the product.
        </p>
        <p>
          <b>Ending.</b> You can disconnect your accounts and stop using {APP_NAME} at any time. We may suspend access
          for misuse.
        </p>
        <p>
          <b>Privacy.</b> How we handle data is explained in our <a href="/privacy">privacy policy</a>.
        </p>
      </div>
    </main>
  );
}
