"""Static framework data: NQS, EYLF v2.0, MTOP v2.0, VEYLDF outcomes.

Kept as Python constants rather than database rows because these
structures change rarely (NQS last substantively revised 2018; EYLF
and MTOP v2.0 released 2022; VEYLDF stable since 2016) and every call
path that needs to label a reflection reads them. Centralising here
means the server, the UI (via /frameworks) and the link-assist prompt
all draw on the same source of truth.

When ACECQA releases a new NQS version, update this file. No migration.
"""
from __future__ import annotations

from typing import TypedDict


class FrameworkItem(TypedDict):
    id: str
    label: str
    description: str


# --- National Quality Standard ---

NQS_QUALITY_AREAS: list[FrameworkItem] = [
    {"id": "1", "label": "Educational program and practice",
     "description": "Program grounded in the approved learning framework, child-centred, planning informed by observation."},
    {"id": "2", "label": "Children's health and safety",
     "description": "Health, safety and physical wellbeing; supervision, incident response and safe routines."},
    {"id": "3", "label": "Physical environment",
     "description": "Fit-for-purpose, safe and inclusive indoor and outdoor environments; sustainability."},
    {"id": "4", "label": "Staffing arrangements",
     "description": "Educator-to-child ratios, qualifications, professional collaboration."},
    {"id": "5", "label": "Relationships with children",
     "description": "Respectful, responsive relationships; dignity and rights; collaborative learning."},
    {"id": "6", "label": "Collaborative partnerships with families and communities",
     "description": "Family engagement, transitions, cultural safety, community connections."},
    {"id": "7", "label": "Governance and leadership",
     "description": "Governance systems, educational leadership, continuous improvement and reflection."},
]

# Full element list, so link assist can propose a specific element rather
# than only a Quality Area. Labels are short enough to render as chips.
NQS_ELEMENTS: list[FrameworkItem] = [
    {"id": "1.1.1", "label": "Approved learning framework",
     "description": "The program draws on the approved learning framework."},
    {"id": "1.1.2", "label": "Child-centred",
     "description": "Decisions respect children as capable learners."},
    {"id": "1.1.3", "label": "Program learning opportunities",
     "description": "All aspects of the program maximise children's learning."},
    {"id": "1.2.1", "label": "Intentional teaching",
     "description": "Educators are deliberate, purposeful and thoughtful."},
    {"id": "1.2.2", "label": "Responsive teaching and scaffolding",
     "description": "Educators respond to children's ideas and scaffold learning."},
    {"id": "1.2.3", "label": "Child-directed learning",
     "description": "Children's agency, capacity to make choices and decisions."},
    {"id": "1.3.1", "label": "Assessment and planning cycle",
     "description": "Ongoing cycle of observation, planning, implementation, evaluation."},
    {"id": "1.3.2", "label": "Critical reflection",
     "description": "Critical reflection on learning drives program planning."},
    {"id": "1.3.3", "label": "Information for families",
     "description": "Families informed about the program and their child's progress."},
    {"id": "2.1.1", "label": "Wellbeing and comfort",
     "description": "Each child's wellbeing and comfort are provided for."},
    {"id": "2.1.2", "label": "Health practices and procedures",
     "description": "Effective hygiene, food and rest practices."},
    {"id": "2.1.3", "label": "Healthy lifestyle",
     "description": "Healthy eating and physical activity promoted."},
    {"id": "2.2.1", "label": "Supervision",
     "description": "At all times, reasonable precautions and adequate supervision."},
    {"id": "2.2.2", "label": "Incident and emergency management",
     "description": "Plans for incidents, emergencies and evacuations."},
    {"id": "2.2.3", "label": "Child protection",
     "description": "Educators aware of responsibilities to protect children."},
    {"id": "3.1.1", "label": "Fit for purpose",
     "description": "Outdoor and indoor spaces, buildings, equipment safe and suitable."},
    {"id": "3.1.2", "label": "Upkeep",
     "description": "Premises, equipment and resources clean and maintained."},
    {"id": "3.2.1", "label": "Inclusive environment",
     "description": "Outdoor and indoor spaces engage every child."},
    {"id": "3.2.2", "label": "Resources support play-based learning",
     "description": "Resources support interest-led, play-based learning."},
    {"id": "3.2.3", "label": "Environmentally responsible",
     "description": "Service shows respect for the environment."},
    {"id": "4.1.1", "label": "Organisation of educators",
     "description": "Educator-to-child ratios and qualifications met at all times."},
    {"id": "4.1.2", "label": "Continuity of staff",
     "description": "Every effort is made to promote continuity."},
    {"id": "4.2.1", "label": "Professional collaboration",
     "description": "Management, educators and staff work collaboratively."},
    {"id": "4.2.2", "label": "Professional standards",
     "description": "Professional standards guide practice, interactions and relationships."},
    {"id": "5.1.1", "label": "Positive educator-to-child interactions",
     "description": "Responsive and meaningful interactions build trusting relationships."},
    {"id": "5.1.2", "label": "Dignity and rights of the child",
     "description": "Dignity and rights of every child maintained."},
    {"id": "5.2.1", "label": "Collaborative learning",
     "description": "Children are supported to collaborate, learn from and help each other."},
    {"id": "5.2.2", "label": "Self-regulation",
     "description": "Educators support self-regulation and conflict resolution."},
    {"id": "6.1.1", "label": "Engagement with the service",
     "description": "Families are supported from enrolment to participate."},
    {"id": "6.1.2", "label": "Parent views respected",
     "description": "Expertise, culture, values and beliefs of families respected."},
    {"id": "6.1.3", "label": "Families are supported",
     "description": "Current information is available to families about the service and relevant community."},
    {"id": "6.2.1", "label": "Transitions",
     "description": "Continuity of learning and transitions optimised for each child."},
    {"id": "6.2.2", "label": "Access and participation",
     "description": "Effective partnerships support children's access, inclusion and participation."},
    {"id": "6.2.3", "label": "Community engagement",
     "description": "Service builds relationships and engages with its community."},
    {"id": "7.1.1", "label": "Service philosophy and purpose",
     "description": "A statement of philosophy guides all aspects of the service."},
    {"id": "7.1.2", "label": "Management systems",
     "description": "Systems in place to manage risk and enable the service to deliver quality education and care."},
    {"id": "7.1.3", "label": "Roles and responsibilities",
     "description": "Roles and responsibilities clearly defined and understood."},
    {"id": "7.2.1", "label": "Continuous improvement",
     "description": "There is an effective self-assessment and quality improvement process."},
    {"id": "7.2.2", "label": "Educational leadership",
     "description": "Educational leader leads the development and implementation of the educational program."},
    {"id": "7.2.3", "label": "Development of professionals",
     "description": "Educators, co-ordinators and staff members' performance is regularly evaluated."},
]


# --- EYLF v2.0 (0-5) ---

EYLF_OUTCOMES: list[FrameworkItem] = [
    {"id": "1", "label": "Children have a strong sense of identity",
     "description": "Feel safe, secure and supported; develop autonomy, agency, resilience; engage respectfully."},
    {"id": "2", "label": "Children are connected with and contribute to their world",
     "description": "Sense of belonging; respond to diversity; respect for the environment."},
    {"id": "3", "label": "Children have a strong sense of wellbeing",
     "description": "Social, emotional and physical wellbeing; take increasing responsibility for their own health."},
    {"id": "4", "label": "Children are confident and involved learners",
     "description": "Curiosity, cooperation, creativity, commitment; resource their own learning."},
    {"id": "5", "label": "Children are effective communicators",
     "description": "Verbal and nonverbal communication; literacies; symbol and pattern systems; ICT."},
]


# --- MTOP v2.0 (school age care, 6-12) ---

MTOP_OUTCOMES: list[FrameworkItem] = [
    {"id": "1", "label": "Children and young people have a strong sense of identity",
     "description": "Feel safe and supported; develop autonomy, resilience; respectful interactions."},
    {"id": "2", "label": "Children and young people are connected with and contribute to their world",
     "description": "Sense of belonging, response to diversity, environmental stewardship."},
    {"id": "3", "label": "Children and young people have a strong sense of wellbeing",
     "description": "Social, emotional, physical health; responsibility for own wellbeing."},
    {"id": "4", "label": "Children and young people are confident and involved learners",
     "description": "Curiosity, creativity, cooperation; using their learning in new contexts."},
    {"id": "5", "label": "Children and young people are effective communicators",
     "description": "Communicate across contexts; use language, texts, and technologies to engage."},
]


# --- VEYLDF (Victoria, birth-8) ---

VEYLDF_OUTCOMES: list[FrameworkItem] = [
    {"id": "1", "label": "Children have a strong sense of identity",
     "description": "Feel safe, secure, supported; develop autonomy and resilience."},
    {"id": "2", "label": "Children are connected with and contribute to their world",
     "description": "Belonging to groups and communities; response to diversity."},
    {"id": "3", "label": "Children have a strong sense of wellbeing",
     "description": "Social, emotional, physical wellbeing; increasing responsibility for own health."},
    {"id": "4", "label": "Children are confident and involved learners",
     "description": "Curiosity, cooperation, creativity, commitment; a range of thinking strategies."},
    {"id": "5", "label": "Children are effective communicators",
     "description": "Verbal, nonverbal, literacies; expressing ideas; technologies as tools."},
]


REFLECTION_KINDS: list[FrameworkItem] = [
    {"id": "individual", "label": "Individual reflection",
     "description": "A single educator's own reflection on their practice."},
    {"id": "team", "label": "Team reflection",
     "description": "A reflection arrived at with colleagues, e.g. in a programming meeting."},
    {"id": "critical", "label": "Critical reflection",
     "description": "Goes beyond description to interrogate assumptions, perspectives and power; the ACECQA Exceeding theme."},
]


def all_frameworks() -> dict:
    """Payload for GET /frameworks. One call primes a client with every
    tag option it needs for the Reflection form."""
    return {
        "nqs_quality_areas": NQS_QUALITY_AREAS,
        "nqs_elements": NQS_ELEMENTS,
        "eylf_outcomes": EYLF_OUTCOMES,
        "mtop_outcomes": MTOP_OUTCOMES,
        "veyldf_outcomes": VEYLDF_OUTCOMES,
        "reflection_kinds": REFLECTION_KINDS,
    }
