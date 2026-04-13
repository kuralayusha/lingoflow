import { RegisterForm } from "@/components/auth/RegisterForm";
import { createServerClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export const metadata = {
  title: "Kayıt Ol · LingoFlow AI",
};

export default async function RegisterPage() {
  try {
    const supabase = await createServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) redirect("/dashboard");
  } catch {
    // env yok
  }

  return <RegisterForm />;
}
