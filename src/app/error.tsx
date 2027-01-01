"use client";

export default function ErrorPage() {
  return (
    <main>
      <div className="bg-bleu text-white"><h1 className="mx-auto max-w-lg px-4 py-6 text-3xl">Un problème technique est survenu</h1></div>
      <div className="mx-auto max-w-lg px-4 py-6">
      <p className=" text-lg">Ce n’est pas de votre fait. Rechargez la page dans un instant.</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="button mt-8 principal"
      >
        Recharger la page
      </button>
      </div>
    </main>
  );
}
