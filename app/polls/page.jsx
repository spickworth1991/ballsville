import PollsClient from "@/components/polls/PollsClient";

export const metadata = {
  title: "Community Polls | Ballsville",
  description: "Vote in Ballsville community polls with your verified Sleeper username.",
};

export default function PollsPage() {
  return <PollsClient />;
}
