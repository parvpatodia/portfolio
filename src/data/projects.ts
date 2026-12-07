// Single source of project content: home index, /work, and /work/[slug].
// Every number here traces to a repo file, log, or the current resume (see LESSONS.md).
import type { ExhibitId } from '../scripts/exhibits';

export type Link = { label: string; href: string };
export type Project = {
  slug: string;
  name: string;
  short: string;
  category: string;
  year: string;
  line: string;
  exhibit: ExhibitId;
  caption: string;
  body: string[];
  results: string[];
  stack: string;
  links: Link[];
};

export const projects: Project[] = [
  {
    slug: 'av-policy-lab',
    short: 'av-policy-lab',
    name: 'av-policy-lab',
    category: 'research',
    year: '2026',
    line: 'Do diffusion planners beat deterministic ones in nuPlan closed-loop? Under standard imitation, no. The write-up shows why.',
    exhibit: 'fan',
    caption: 'schematic: six diffusion samples denoise into a spread of maneuvers, then collapse onto the deterministic path (dashed).',
    body: [
      'Diffusion planners are justified by multimodality, so their edge over a deterministic planner should grow where a scene forces a decision. I tested that directly with a pre-registered 2×2 (head × goal type, 3 seeds, 800 scenarios, two traffic modes) against a capacity-matched deterministic head. It does not grow.',
      'The diagnostics explain the null. Under single-future imitation the diffusion policy collapses to a near-deterministic point estimate. A positive control shows the same head learns two modes when the data has two, so the collapse comes from the training signal, not the architecture. The standard closed-loop metrics are also heavily saturated, and the null holds with the ceiling removed.',
      'The follow-up locates the real bottleneck. A 6-mode policy already contains better maneuvers than the deterministic head, but its own choice among them is no better than random, and the gap widens under learned SMART reactive agents.'
    ],
    results: [
      'best of 6 modes beats the deterministic head by +0.144 ± 0.025 CLS (3 seeds)',
      'the policy\'s own mode pick: +0.007, no better than random',
      'diffusion samples sit a median 0.47 m from the deterministic plan'
    ],
    stack: 'PyTorch, nuPlan, Wayformer-style encoder, DDPM / DDIM heads from scratch, A100s via SLURM',
    links: [
      { label: 'repo', href: 'https://github.com/parvpatodia/av-policy-lab' },
      { label: 'write-up', href: 'https://github.com/parvpatodia/av-policy-lab/blob/frontier-upgrade/docs/frontier/PAPER.md' }
    ]
  },
  {
    slug: 'phi',
    short: 'Φ so-101',
    name: 'Φ · SO-101',
    category: 'robot learning',
    year: '2026',
    line: 'A local studio that takes an SO-101 arm from setup to an evaluated policy, and VLA policies improved with RL in simulation.',
    exhibit: 'arm',
    caption: 'schematic: inverse kinematics places the wrist, the gripper closes, the cube lifts. A lift task like this is what the RL numbers below measure.',
    body: [
      'Φ (Physical Hardware Intelligence) is the robotics group at Northeastern Silicon Valley that I founded with three classmates. It runs one open LeRobot pipeline for the SO-ARM101 arm, from teleoperated demos to trained policies.',
      'I started Phi Studio and wrote most of it: one local web app for the whole loop. It finds each arm\'s port and camera during setup, calibrates and teleoperates, drives the SO-101 CAD from live joint readings, and inspects every episode against a 3D twin with per-joint signals. It flags bad episodes (idle starts, follower lag, a squeezed grasp, a joint jump faster than the servo can turn) with thresholds measured on our own recordings. It trains on the cluster over SLURM with chained jobs that resume from checkpoints, and reports a policy\'s success rate with a 95% interval.',
      'My research track is VLAs and RL. I fine-tuned π0 / π0.5 and SmolVLA on HPC, built an approximate MuJoCo replica of the SO-101, and used RL to push a fine-tuned policy past what imitation alone reached on a lift task in simulation.'
    ],
    results: [
      'Phi Studio: 70 of 108 commits, about two-thirds of the code',
      'PPO raised π0.5 lift success in simulation from 10/128 to 61/128',
      'a residual SAC policy reached 113/128 (simulation)'
    ],
    stack: 'LeRobot, π0 / π0.5, SmolVLA, MuJoCo, PPO, SAC, SLURM, TypeScript, Python',
    links: [
      { label: 'phi-studio', href: 'https://github.com/physical-hardware-intelligence/phi-studio' },
      { label: 'phi', href: 'https://github.com/physical-hardware-intelligence/phi' }
    ]
  },
  {
    slug: 'laksh-ai',
    short: 'laksh.ai',
    name: 'Laksh.ai',
    category: 'product · hackathon',
    year: '2026',
    line: 'Upload a jump-shot video, get a scout report: 3D pose to biomechanics to the nearest NBA player.',
    exhibit: 'pose',
    caption: 'schematic: pose keypoints through dip, set, and release, the motion Laksh turns into eight metrics.',
    body: [
      'MediaPipe Pose tracks the shooter in 3D. A physics pipeline turns the motion into 8 biomechanical metrics: release velocity, arc, knee and elbow angle, kinetic sync, fluidity, hip rotation, and balance.',
      'ChromaDB finds the nearest of about 500 active NBA player profiles by cosine similarity. The profiles are 8D vectors derived from box-score stats. Gemini 2.5 Flash then writes the report and three drills.',
      'Presented at the YC × Google DeepMind hackathon, and won a prize at the AI Prototype to Product hackathon.'
    ],
    results: [
      '8D kinematic fingerprint from 3D pose',
      'nearest match among ~500 NBA profiles',
      'FastAPI + React app, Dockerized'
    ],
    stack: 'MediaPipe, ChromaDB, Gemini 2.5 Flash, FastAPI, React, Docker',
    links: [{ label: 'repo', href: 'https://github.com/parvpatodia/Laksh_AI' }]
  },
  {
    slug: 'vit-from-scratch',
    short: 'vit',
    name: 'Vision Transformer from scratch',
    category: 'study',
    year: '2026',
    line: 'Patch embedding, multi-head attention, and transformer blocks by hand, then ablated to see which parts carry the model.',
    exhibit: 'vit',
    caption: 'schematic: the image splits into 16 patch tokens plus a CLS token, and CLS attends most to the patches that hold the object.',
    body: [
      'No pretrained weights. On CIFAR-10, 12 ablations at a matched ~1.21M parameters show which parts carry the model: removing residual connections costs 30.6 points, and Post-Norm adds 2.4.',
      'On LEVIR-CD change detection, a Siamese ViT, U-Net, and Swin share one training pipeline. The CNN wins, which fits the idea that local inductive bias still matters on high-resolution, imbalanced masks.'
    ],
    results: [
      'no residuals: 78.3% → 47.6% on CIFAR-10',
      'LEVIR-CD F1: U-Net 0.884 · Swin 0.861 · ViT 0.824',
      'best epoch chosen by validation F1, from the logs'
    ],
    stack: 'PyTorch, CIFAR-10, LEVIR-CD',
    links: [{ label: 'repo', href: 'https://github.com/parvpatodia/vit-from-scratch' }]
  },
  {
    slug: 'achilles',
    short: 'achilles',
    name: 'Achilles tendon load',
    category: 'biomechanics',
    year: '2026',
    line: 'Can a cheap insole-style signal recover the load inside the Achilles tendon, the quantity that drives injury?',
    exhibit: 'gait',
    caption: 'schematic: over one gait cycle the tendon (amber) thickens with force, which peaks at push-off. The trace on the right is that force curve.',
    body: [
      'Tendon force (ankle moment over moment arm), stress, and strain are computed on two open BMClab datasets and cross-checked against OpenSim, which agrees within about 16%. A full OpenSim pipeline (scale, IK, inverse dynamics) runs on a second walking dataset.',
      'Models then predict the whole force curve from six wearable-style inputs, scored with 5-fold cross-validation that holds out whole people.'
    ],
    results: [
      '73 people, 839 walking + running step-cycles',
      'R² 0.98 against a 0.91 no-skill floor (0.94 in the loaded phase)',
      'linear model recommended: 7.5% peak-force error'
    ],
    stack: 'Python, OpenSim, scikit-learn, CI',
    links: [{ label: 'repo', href: 'https://github.com/parvpatodia/Achilles-Tendon-Load-using-OpenSim' }]
  }
];

export const more: Array<{ name: string; line: string; href: string }> = [
  { name: 'Robocurve tasks', line: 'Four contact-rich manipulation tasks accepted into the Robocurve benchmarking program: pin fit, corner-stop registration, a three-gear train meshed by contact, and a U-joint cross.', href: 'https://github.com/robocurve/benchmark-tasks/pulls?q=is%3Apr+is%3Amerged+author%3Aparvpatodia' },
  { name: 'Feynman-Loop', line: 'An MCP connector for Claude, Cursor, ChatGPT, and Gemini that asks you to explain what you just learned, then scores the explanation against your own sources.', href: 'https://github.com/parvpatodia/Feynman-Loop' },
  { name: 'career-ops', line: 'A job-search system on Claude Code: 14 skill modes, a Go dashboard, PDF generation, batch processing.', href: 'https://github.com/parvpatodia/career-ops' },
  { name: 'Trace', line: 'A multi-LLM newsletter agent that infers what you are curious about.', href: 'https://github.com/parvpatodia/Trace' },
  { name: 'TaskRoute', line: 'Scores LLM APIs and compute services on cost, latency, quality, reliability, and switching cost, then ranks them for a task and budget.', href: 'https://github.com/parvpatodia/TaskRoute' },
  { name: 'MediTrack', line: 'Equipment tracking with visual-memory AI for semantic search over surveillance footage. Memories.ai hackathon.', href: 'https://github.com/parvpatodia/MediTrack' },
  { name: 'CRPO', line: 'Contrastive reasoning prompt optimization across math, reasoning, fact verification, and code.', href: 'https://github.com/parvpatodia/CRPO-Cross-Domain-Optimization' }
];

export const experience = [
  { role: 'Founder', org: 'Physical Hardware Intelligence (Φ)', where: 'San Jose', when: 'Jun 2026 – now', note: 'One of four founders of the robotics group at Northeastern Silicon Valley (faculty sponsor Prof. Ilmi Yoon). I started and wrote most of Phi Studio; my research track is VLAs and RL for the SO-ARM101.', href: '/work/phi' },
  { role: 'Career Peer Advisor', org: 'Northeastern University', where: 'San Jose', when: 'Aug 2026 – now', note: 'Advise graduate students on resumes, LinkedIn, and interviews, specializing in research and data analytics.' },
  { role: 'Graduate TA, Foundations of AI', org: 'Northeastern University', where: 'San Jose', when: 'Jan – Apr 2026', note: 'Weekly office hours for 30+ students on model reasoning, debugging, and ML evaluation; designed assignments.' },
  { role: 'Senior Officer, Site Reliability', org: 'United Overseas Bank', where: 'Singapore', when: 'Jul 2024 – Jun 2025', note: 'Monitored production banking infrastructure with GENEOS, improving incident visibility by 30%; ran scalability checks across AWS and VMware.' },
  { role: 'Autonomous Vehicle Test Engineer', org: 'Venti Technologies', where: 'Singapore', when: 'Jun – Aug 2023', note: 'Tested autonomous prime movers at a Singapore port. Designed 15+ edge-case scenarios that, with the engineering team, surfaced 4 safety-critical perception defects; cut testing cycle time by 15%.' }
];

export const education = [
  { school: 'Northeastern University', degree: 'M.S. Artificial Intelligence', when: '2025 – 2027', note: 'GPA 3.92. Fall 2026: Computational Robotics (MuSHR, ROS) and the AI Capstone, on RL fine-tuning of VLA policies.' },
  { school: 'Nanyang Technological University', degree: 'B.E. Mechanical Engineering, minor in Computing & Data Analysis', when: '2020 – 2024', note: 'Final-year project on drivetrain condition monitoring earned an FYP Research Award.' }
];

export const writing = [
  { title: 'When Multimodality Doesn\'t Help: A Diagnostic of Diffusion Planners on nuPlan Closed-Loop', meta: 'MS research write-up · 2026 · not peer-reviewed', href: 'https://github.com/parvpatodia/av-policy-lab/blob/frontier-upgrade/docs/frontier/PAPER.md' },
  { title: 'Next generation e-drivetrain for automated mobile robot, part I: condition monitoring', meta: 'NTU final-year project · DR-NTU · 2024 · FYP Research Award', href: 'https://hdl.handle.net/10356/177667' }
];

export const stack = [
  { k: 'languages', v: 'Python, C++, TypeScript, SQL, MATLAB' },
  { k: 'ml', v: 'PyTorch, Transformers, DDPM / DDIM, scikit-learn, OpenCV, MediaPipe' },
  { k: 'robot learning', v: 'LeRobot, ACT, Diffusion Policy, SmolVLA, π0 / π0.5, PPO, SAC' },
  { k: 'simulation', v: 'MuJoCo, nuPlan, OpenSim, ROS / RViz' },
  { k: 'infra', v: 'SLURM / HPC (A100), Hugging Face, Docker, AWS, GCP, FastAPI, React' }
];
