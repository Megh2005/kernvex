import { MongoDBAdapter } from "@auth/mongodb-adapter";
import { redirect } from "next/navigation";
import { getServerSession, type NextAuthOptions } from "next-auth";
import GitHubProvider from "next-auth/providers/github";
import { getClientPromise, getDatabase } from "@/lib/db";

/**
 * Kernvex Root NextAuth Configuration
 * Strictly configured with MongoDBAdapter, GitHub OAuth (with repo access),
 * database session strategy, and custom user upsert callbacks.
 */
export const authOptions: NextAuthOptions = {
  adapter: MongoDBAdapter(getClientPromise(), {
    databaseName: "kernvex",
  }) as unknown as NextAuthOptions["adapter"],

  providers: [
    GitHubProvider({
      clientId: process.env.GITHUB_ID || "",
      clientSecret: process.env.GITHUB_SECRET || "",
      authorization: {
        params: {
          // Requests access to private repositories, user profile, and primary email
          scope: "read:user user:email repo",
        },
      },
    }),
  ],

  session: {
    strategy: "database",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },

  pages: {
    signIn: "/signin",
  },

  callbacks: {
    async signIn({ user, account, profile }) {
      if (!user.email) return true;
      try {
        const db = await getDatabase();
        const usersCol = db.collection("users");

        // Upsert user record with role and createdAt
        await usersCol.updateOne(
          { email: user.email },
          {
            $setOnInsert: {
              createdAt: new Date().toISOString(),
              role: "developer",
            },
            $set: {
              name: user.name || profile?.name,
              image:
                user.image || (profile as { avatar_url?: string })?.avatar_url,
              githubId: account?.providerAccountId,
              updatedAt: new Date().toISOString(),
            },
          },
          { upsert: true },
        );
      } catch (err) {
        console.error("[NextAuth signIn callback]", err);
      }
      return true;
    },

    async session({ session, user }) {
      if (session.user) {
        (session.user as { id?: string }).id = user.id;
        (session.user as { role?: string }).role =
          (user as { role?: string }).role || "developer";
        (session.user as { createdAt?: string }).createdAt =
          (user as { createdAt?: string }).createdAt ||
          new Date().toISOString();
      }
      return session;
    },
  },

  secret:
    process.env.NEXTAUTH_SECRET ||
    "kernvex-production-auth-secret-key-32-chars-minimum",
};

/**
 * Server Component Session Helper
 */
export async function auth() {
  return await getServerSession(authOptions);
}

/**
 * Server-side Sign In redirect helper
 */
export async function signIn(provider = "github", callbackUrl = "/") {
  redirect(
    `/api/auth/signin/${provider}?callbackUrl=${encodeURIComponent(callbackUrl)}`,
  );
}

/**
 * Server-side Sign Out redirect helper
 */
export async function signOut(callbackUrl = "/") {
  redirect(`/api/auth/signout?callbackUrl=${encodeURIComponent(callbackUrl)}`);
}
