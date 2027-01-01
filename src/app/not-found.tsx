import Link from "next/link";

export default function NotFound() {
  return (
    <main>
      <div className="bg-bleu text-white"><h1 className="mx-auto max-w-lg px-4 py-6 text-3xl">Cette page n’existe pas</h1></div>
      <div className="mx-auto max-w-lg px-4 py-6">
      <p className=" text-lg">Le lien est peut-être incomplet, ou la page a été retirée.</p>
      <Link href="/" className="button mt-8 principal">
        Retour à l’accueil
      </Link>
      </div>
    </main>
  );
}
