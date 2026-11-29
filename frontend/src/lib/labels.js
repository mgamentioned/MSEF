export const INTEREST_LABELS = {
  biology: "Biology & health",
  chemistry: "Chemistry",
  physics: "Physics & astronomy",
  environmental: "Environmental science",
  engineering: "Engineering & robotics",
  computer_science: "Computer science & AI",
  math_data: "Math & data science",
  earth_science: "Earth science",
  other: "Other",
};

export const EXPERTISE_LABELS = {
  research_design: "Research & experimental design",
  lab_safety: "Lab techniques & safety",
  data_analysis: "Data analysis & statistics",
  coding: "Coding & computational modeling",
  engineering: "Engineering & prototyping",
  other: "Other",
};

export const SUPPORT_LABELS = {
  research_question: "Research question",
  experimental_design: "Experimental design",
  data_analysis: "Data analysis",
  presentation: "Presentation & poster",
  general: "General guidance",
  other: "Other support",
};

export const STAGE_LABELS = {
  exploring: "Exploring ideas",
  planning: "Planning",
  testing: "Testing / building",
  sharing: "Sharing results",
};

// turns saved values into readable tags; "other" becomes the mentor's own words
export function tagsFor(values, labels, otherText) {
  const tags = values.filter((v) => v !== "other").map((v) => labels[v] ?? v);
  if (values.includes("other") && otherText) tags.push(otherText);
  return tags;
}
