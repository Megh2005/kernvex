import NextAuth from "next-auth";
import { auth, authOptions, signIn, signOut } from "@/auth";

const handler = NextAuth(authOptions);

export { handler as GET, handler as POST, auth, signIn, signOut };
