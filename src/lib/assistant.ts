export const projectSnapshot = {
  name: "Website redesign",
  progress: 72,
  status: "On track",
  deadline: "October 28, 2024",
  milestones: [
    { name: "Design approval", status: "Complete", due: "October 14, 2024" },
    { name: "Development handoff", status: "In progress", due: "October 23, 2024" },
    { name: "QA and launch", status: "Upcoming", due: "October 28, 2024" },
  ],
  tasks: [
    { name: "Review homepage wireframes", status: "In progress", due: "October 21, 2024", owner: "Jordan Miller" },
    { name: "Finalize mobile navigation", status: "Blocked", due: "October 22, 2024", owner: "Alex Lee" },
    { name: "Approve homepage copy", status: "Complete", due: "October 18, 2024", owner: "Sophie Kim" },
  ],
};

export const assistantSources = [
  { label: "Website redesign · project overview", href: "#project-website-redesign" },
  { label: "Website redesign · task list", href: "#tasks-website-redesign" },
];

export function answerFromDemoData(question: string) {
  const normalized = question.toLowerCase();
  if (normalized.includes("risk") || normalized.includes("launch") || normalized.includes("block")) {
    return "One item to watch: “Finalize mobile navigation” is currently blocked and due October 22, two days before the development handoff milestone. The project is 72% complete and marked on track, so confirm the blocker owner and unblock it before the handoff. This assessment is based on the sample project snapshot.";
  }
  if (normalized.includes("week") || normalized.includes("changed") || normalized.includes("summary")) {
    return "The sample project is 72% complete and remains on track for October 28. Homepage copy approval is complete, wireframe review is in progress, and mobile navigation is blocked. Development handoff is the next milestone on October 23.";
  }
  return "I can help with the sample Website redesign project. It is 72% complete, marked on track, and has a launch deadline of October 28. The mobile navigation task is currently blocked; ask me about risks, milestones, or task progress for more detail.";
}
