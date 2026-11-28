import { getServerSession } from "next-auth";
import { authOptions } from "@/auth";

export interface AuthenticatedUser {
  id: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
  role: string;
}

/**
 * Retrieve the active session on the server side.
 */
export async function getServerAuthSession() {
  return await getServerSession(authOptions);
}

/**
 * Retrieve the current authenticated user object or null.
 */
export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  const session = await getServerAuthSession();
  if (!session?.user) return null;

  const u = session.user as {
    id?: string;
    name?: string | null;
    email?: string | null;
    image?: string | null;
    role?: string;
  };

  return {
    id: u.id || u.email || "anonymous_user",
    name: u.name,
    email: u.email,
    image: u.image,
    role: u.role || "developer",
  };
}

/**
 * Require authentication or throw an error for protected operations.
 */
export async function requireAuthUser(): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error(
      "Unauthorized: You must be signed in with GitHub to perform this action.",
    );
  }
  return user;
}
