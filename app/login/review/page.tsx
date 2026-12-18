import { AuthDecor } from "@/components/shapes";
import { Logo } from "@/components/logo";
import { ReviewForm } from "./review-form";

export const metadata = { title: "Reviewer sign-in", robots: { index: false } };

/** Password sign-in for platform reviewers. Everyone else signs in with Google or an email link. */
export default function ReviewerLogin() {
  return (
    <main className="auth">
      <AuthDecor />
      <section className="card stack" style={{ maxWidth: 420, width: "100%" }}>
        <div className="stack-sm">
          <span className="brand-name">
            <Logo height={30} />
          </span>
          <h1>Reviewer sign-in</h1>
          <p className="muted">For app reviewers using the test account they were given.</p>
        </div>
        <ReviewForm />
      </section>
    </main>
  );
}
