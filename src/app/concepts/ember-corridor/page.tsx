import { redirect } from "next/navigation";

/* "The Corridor" was selected as the live homepage — see src/app/page.tsx.
   This route survives only so old links and the concept gallery keep working. */
export default function EmberCorridorConcept() {
  redirect("/");
}
