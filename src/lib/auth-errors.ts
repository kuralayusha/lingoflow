/** Maps Supabase Auth error messages to short user-facing text. */
export function mapAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials"))
    return "Incorrect email or password.";
  if (m.includes("user already registered"))
    return "An account with this email already exists.";
  if (m.includes("email not confirmed"))
    return "You need to verify your email address.";
  if (m.includes("password should be at least"))
    return "Password is too short; choose a longer one.";
  if (m.includes("invalid email"))
    return "Enter a valid email address.";
  if (m.includes("unable to validate email"))
    return "Could not verify the email. Check the address.";
  if (m.includes("signup_disabled") || m.includes("signups not allowed"))
    return "New sign-ups are currently closed.";
  if (m.includes("rate limit") || m.includes("too many"))
    return "Too many attempts. Please try again later.";
  if (m.includes("network") || m.includes("fetch"))
    return "Connection problem. Check your internet and try again.";
  return message;
}
