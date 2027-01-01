"use client";

export default function ErrorPage() {
  return (
    <main className="mx-auto max-w-lg px-5 py-16">
      <h1 className="text-4xl">Un problème technique est survenu</h1>
      <p className="mt-4 text-lg">Ce n’est pas de votre fait. Rechargez la page dans un instant.</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="button mt-8 bg-primary text-on-primary"
      >
        Recharger la page
      </button>
    </main>
  );
}
