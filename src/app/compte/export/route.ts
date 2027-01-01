import { callAsUser, currentUser } from "@/lib/session";

export async function GET() {
  if (!(await currentUser())) return new Response("Non connecté", { status: 401 });
  const data = await callAsUser("export_my_data");
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="mes-donnees.json"',
      "cache-control": "private, no-store",
    },
  });
}
