import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in · Stack" };

export default async function Login({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : null;
  return (
    <main>
      <h1>Sign in to Stack</h1>
      <p className="sub">No password needed. We&apos;ll email you a link.</p>
      {error && <p className="notice error">{error}</p>}
      <section className="card">
        <Suspense fallback={null}>
          <LoginForm />
        </Suspense>
      </section>
    </main>
  );
}
