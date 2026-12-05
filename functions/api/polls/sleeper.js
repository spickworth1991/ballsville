import { pollJson, sleeperUser } from "../../_lib/polls.js";

export async function onRequestGet({ request }) {
  try {
    const username = new URL(request.url).searchParams.get("username");
    const user = await sleeperUser(username);
    return user ? pollJson({ user }) : pollJson({ error: "No Sleeper account was found with that username." }, 404);
  } catch (error) {
    return pollJson({ error: error?.message || "Sleeper lookup failed." }, 500);
  }
}
