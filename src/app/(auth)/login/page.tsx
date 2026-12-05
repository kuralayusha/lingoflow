import { LoginForm } from "@/components/auth/LoginForm";
import { createServerClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export const metadata = {
  title: "Sign In · LingoFlow AI",
};

export default async function LoginPage() {
  try {
    const supabase = await createServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) redirect("/dashboard");
  } catch {
    // no env — the form is still shown
  }

  return <LoginForm />;
}
