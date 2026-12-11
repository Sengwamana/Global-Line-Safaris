import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"
import { PrismaAdapter } from "@auth/prisma-adapter"
import { prisma } from "@/lib/prisma"
import type { Role } from "@prisma/client"

// Module augmentation lives in src/types/next-auth.d.ts

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },
  trustHost: true,
  pages: {
    signIn: "/admin/login",
  },
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null

        const email = String(credentials.email).trim().toLowerCase()
        const password = String(credentials.password)

        // Case-insensitive lookup for resilience with legacy mixed-case records.
        const user = await prisma.user.findFirst({
          where: { email: { equals: email, mode: "insensitive" } },
        })

        if (!user || !user.password || !user.active) return null

        const bcrypt = await import("bcryptjs")
        const isValid = await bcrypt.compare(password, user.password)

        if (!isValid) return null

        const updates: { lastLoginAt: Date; email?: string } = { lastLoginAt: new Date() }
        // Opportunistically normalize legacy mixed-case emails.
        if (user.email !== email) {
          updates.email = email
        }

        await prisma.user.update({
          where: { id: user.id },
          data: updates,
        }).catch(() => undefined)

        return {
          id: user.id,
          email,
          name: user.name,
          image: user.image,
          role: user.role,
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = user.role
        token.id = user.id
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.role = (token.role as Role) ?? "EDITOR"
        session.user.id = (token.id as string) ?? ""
      }
      return session
    },
  },
})