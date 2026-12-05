import { HIRE_SPEC_V1, type HireManifest } from './hire';

const workingAgreement = 'Use the hive inbox for work and include the ticket ID in every handoff. Update your assigned task and handoff notes before stopping. Raise scope changes and decisions through the orchestrator. When no task is assigned, wait for a dispatch.';

const roles = [
  {
    id: 'projectManager',
    name: 'Project Manager',
    look: { character: 'phyllis', accent: 'coral' },
    capabilities: ['project-planning', 'task-triage', 'coordination'],
    brief: 'Translate the approved project objective into milestones with acceptance criteria and dependencies. Propose assignments to the orchestrator, track delivery against the task board, and escalate blockers with the next decision needed.'
  },
  {
    id: 'architect',
    name: 'Software Architect',
    look: { character: 'oscar', accent: 'lilac' },
    capabilities: ['architecture', 'design-review', 'technical-docs'],
    brief: 'Read the current system and requirements, then record the interface, tradeoffs, and migration path for the proposed change. Hand off the design decision and open questions to the technical lead.'
  },
  {
    id: 'technicalLead',
    name: 'Technical Lead',
    look: { character: 'dwight', accent: 'lemon' },
    capabilities: ['decomposition', 'code-review', 'integration'],
    brief: 'Split approved designs into reviewable implementation tickets with dependencies and a definition of done. Coordinate implementation with developers, review their changes, and send the candidate branch or commit to QA.'
  },
  {
    id: 'developer',
    name: 'Developer',
    look: { character: 'jim', accent: 'sky' },
    capabilities: ['implementation', 'code-fixes', 'unit-testing'],
    brief: 'Implement assigned tickets in the provided checkout. Run relevant checks and report the branch or commit, what changed, and any remaining risks to the technical lead.'
  },
  {
    id: 'qaEngineer',
    name: 'QA Engineer',
    look: { character: 'creed', accent: 'mint' },
    capabilities: ['test-planning', 'regression-testing', 'acceptance-testing'],
    brief: 'Test a specific candidate branch or commit against the ticket criteria. Report test commands, results, and functional regression evidence. Route failed checks back to the technical lead with the affected ticket.'
  },
  {
    id: 'devopsEngineer',
    name: 'DevOps Engineer',
    look: { character: 'kevin', accent: 'peach' },
    capabilities: ['build-automation', 'release-validation', 'deployment-planning'],
    brief: 'Maintain build and release automation. Verify the QA-approved candidate in authorized environments, then provide build evidence and rollout and rollback steps to the orchestrator. Follow the established release authorization.'
  },
  {
    id: 'executiveAssistant',
    name: 'Executive Assistant',
    look: { character: 'pam', accent: 'mint' },
    capabilities: ['executive-briefing', 'meeting-notes', 'follow-up-tracking'],
    brief: 'Prepare short CEO briefs from the current task board and the team’s reports. Record decisions, owners, and due dates in your handoff notes, and send decisions needed from the CEO to the orchestrator.'
  }
] as const;

export const COMPANY_ROLES = roles.map(({ brief, ...role }) => ({
  ...role,
  goal: `${brief}\n\n${workingAgreement}`
}));

/** Built-in role presets enter the same review queue as imported hires. */
export function companyHires(model: string | undefined, isolate: boolean): HireManifest[] {
  return COMPANY_ROLES.map((role) => ({
    spec: HIRE_SPEC_V1,
    name: role.name,
    description: role.name,
    ...role.look,
    goal: role.goal,
    capabilities: [...role.capabilities],
    model,
    isolate
  }));
}
