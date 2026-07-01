import { redirect } from "next/navigation";

// There's no standalone /services overview — the three disciplines live at
// /services/{creators,growth,community}. Land a guessed /services on the first
// one so the URL never 404s. (Nav links target the specific pages directly.)
export default function ServicesIndex() {
  redirect("/services/creators");
}
