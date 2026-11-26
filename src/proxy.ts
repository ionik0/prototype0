import { clerkMiddleware } from "@clerk/nextjs/server";

// Optimistic redirect for signed-out visitors. The real checks live next to the data:
// every API route calls auth() itself, and the app shell only renders for a signed-in user.
const PROTECTED = /^\/(dashboard|board|onboarding|memory)(\/|$)/;

export default clerkMiddleware(async (auth, req) => {
  if (PROTECTED.test(req.nextUrl.pathname)) await auth.protect();
});

export const config = {
  matcher: [
    // Skip Next.js internals and static files
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
