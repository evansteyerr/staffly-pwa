import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-lg px-5 py-16">
      <h1 className="text-4xl">Cette page n’existe pas</h1>
      <p className="mt-4 text-lg">Le lien est peut-être incomplet, ou la page a été retirée.</p>
      <Link href="/" className="button mt-8 bg-primary text-on-primary">
        Retour à l’accueil
      </Link>
    </main>
  );
}
