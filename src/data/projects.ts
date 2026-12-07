// Single source of project content: home index, /work, and /work/[slug].
// Every number here traces to a repo file, log, or the current resume (see LESSONS.md).
import type { ExhibitId } from '../scripts/exhibits';
import type { Exhibit3D } from '../scripts/field3d';

export type Link = { label: string; href: string };
export type Project = {
  slug: string;
  name: string;
  short: string;
  category: string;
  year: string;
  line: string;
  exhibit: ExhibitId;
  robot?: Exhibit3D;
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
    robot: 'car',
    caption: 'schematic motion: six diffusion samples denoise into a spread of maneuvers, then collapse onto the deterministic plan (dashed).',
    body: [
      'Diffusion planners are justified by multimodality, so their edge over a deterministic planner should grow where a scene forces a decision. I tested that directly with a pre-registered 2×2 (head × goal type, 3 seeds, 800 scenarios, two traffic modes) against a capacity-matched deterministic head. It does not grow.',
      'The diagnostics explain the null. Under single-future imitation the diffusion policy collapses to a near-deterministic point estimate. A positive control shows the same head learns two modes when the data has two, so the collapse comes from the training signal, not the architecture. The standard closed-loop metrics are also heavily saturated, and the null holds with the ceiling removed.',
      'The follow-up locates the real bottleneck. A 6-mode policy already contains better maneuvers than the deterministic head, but its own choice among them is no better than random, and in a one-seed run the gap widens under learned SMART reactive agents.'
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
    robot: 'so101',
    caption: 'two SO-101 arms built from the real CAD and joint chain (TheRobotStudio, Apache-2.0), posed by inverse kinematics. Each picks and lifts a cube, the lift task the RL numbers below measure. Scripted motion, not a policy rollout.',
    body: [
      'Φ (Physical Hardware Intelligence) is the robotics group at Northeastern Silicon Valley that I founded with three classmates. It runs one open LeRobot pipeline for the SO-ARM101 arm, from teleoperated demos to trained policies, and our two SO-101 arms now fold laundry with Ilia Larchenko\'s LeHome Challenge policy.',
      'I started Phi Studio and wrote most of its commits: one local web app for the whole loop, from rig setup and calibration to datasets, training, and evaluation. Its strongest part today is the data side. It inspects every recorded episode against a 3D twin with per-joint signals, and flags bad ones (idle starts, follower lag, a squeezed grasp, a joint jump faster than the servo can turn) with thresholds measured on our own recordings. Every page runs on a simulated rig; on real arms it drives LeRobot\'s own commands for now, and cluster training over SLURM is built but not yet run end to end.',
      'My research track is VLAs and RL. I fine-tuned π0 / π0.5 and SmolVLA on HPC, built an approximate MuJoCo replica of the SO-101, and used RL to push a fine-tuned policy past what imitation alone reached on a lift task in simulation.',
      'Φ also works in public. With Yashvardhan Gupta I co-host the Φ podcast: episode 1 with Chethan Bhateja of Dyna Robotics on learning from human video, episode 2 with Yip Jia Qi of Menlo Research on open-source humanoids. In November we hosted Lucen Robotics\' founders for a fireside chat and a hands-on session with their robots.'
    ],
    results: [
      'Phi Studio: 70 of 108 commits',
      'PPO raised π0.5 lift success in simulation from 10/128 to 61/128',
      'a residual SAC policy reached 113/128 (simulation)'
    ],
    stack: 'LeRobot, π0 / π0.5, SmolVLA, MuJoCo, PPO, SAC, SLURM, TypeScript, Python',
    links: [
      { label: 'phi-studio', href: 'https://github.com/physical-hardware-intelligence/phi-studio' },
      { label: 'phi', href: 'https://github.com/physical-hardware-intelligence/phi' },
      { label: 'smolvla explainer', href: 'https://physical-hardware-intelligence.github.io/blog/smolvla-explained.html' }
    ]
  },
  {
    slug: 'robocurve',
    short: 'robocurve',
    name: 'Robocurve benchmark',
    category: 'benchmark · 7th of 88',
    year: '2026',
    line: 'Simulated two-arm manipulation tasks for Robocurve\'s benchmarking program. Our team placed 7th of 88, alongside labs from UCL, UCLA, and CMU.',
    exhibit: 'arm',
    robot: 'yam',
    caption: 'two I2RT YAM arms built from the real CAD and joint chain (MIT), bases 61 cm apart as in the tasks, posed by inverse kinematics. Each seats a gear against a fixed one so the train turns: a simplified gear-train task, scripted, not a policy rollout.',
    body: [
      'Robocurve builds open evaluations for robot policies. Over three weeks, four of us from Φ (Aayush Katoch, Vandit Vasa, Yashvardhan Gupta, and I) wrote simulated tasks for a two-arm YAM rig in Isaac Lab, from closing an egg carton to tossing diced potato in a pan. 23 of the team\'s tasks made it into the benchmark, all open source, and the team placed 7th of 88.',
      'Four of the accepted tasks are mine, all contact-rich: fit the pin that matches a hole and seat it; register a workpiece against a corner stop; mesh a three-gear train, finding each gear\'s tooth phase by contact; and fit a U-joint cross that is longer than its yoke\'s ear gap by pushing one journal through, swinging it level, and sliding it back. Each comes with a written scoring rule, part dimensions traced to real catalog parts, and a scripted demo that scores 1.0. Dream Labs\' Dream-1 policy, run on the same tasks, scored 0 on all four.'
    ],
    results: [
      'team: 7th of 88 in the Robocurve benchmarking program',
      '23 team tasks accepted into the benchmark, 4 of them mine',
      'my tasks: pin fit, corner-stop registration, three-gear train, U-joint cross',
      'on my four tasks: scripted demos 1.0, Dream-1 policy 0'
    ],
    stack: 'Isaac Lab, Isaac Sim, Python, I2RT YAM (two arms)',
    links: [
      { label: 'my merged tasks', href: 'https://github.com/robocurve/benchmark-tasks/pulls?q=is%3Apr+is%3Amerged+author%3Aparvpatodia' },
      { label: 'gear-train task', href: 'https://github.com/robocurve/benchmark-tasks/pull/893' }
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
    caption: 'schematic: the ball\'s tracked positions from release to rim. Arc and release velocity are two of the eight metrics Laksh reports.',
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
      'On LEVIR-CD change detection, run as a team, a Siamese ViT, U-Net, and Swin share one training pipeline. The CNN wins, which fits the idea that local inductive bias still matters on high-resolution, imbalanced masks.'
    ],
    results: [
      'no residuals: 78.3% → 47.6% on CIFAR-10',
      'LEVIR-CD F1 (team runs): U-Net 0.884 · Swin 0.861 · ViT 0.824',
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
      'running: R² 0.98 against a 0.91 no-skill floor (0.94 in the loaded phase)',
      'linear model recommended: 7.5% peak-force error'
    ],
    stack: 'Python, OpenSim, scikit-learn, CI',
    links: [{ label: 'repo', href: 'https://github.com/parvpatodia/Achilles-Tendon-Load-using-OpenSim' }]
  }
];

export const more: Array<{ name: string; line: string; href: string }> = [
  { name: 'Feynman-Loop', line: 'An MCP connector for Claude, Cursor, ChatGPT, and Gemini that asks you to explain what you just learned, then scores the explanation against your own sources.', href: 'https://github.com/parvpatodia/Feynman-Loop' },
  { name: 'career-ops-v2', line: 'My extension of the open-source career-ops: an autonomous job-application pipeline with a verify-or-abstain submission gate and an event-sourced store. 197 of its 232 commits are mine.', href: 'https://github.com/parvpatodia/career-ops-v2' },
  { name: 'TaskRoute', line: 'Scores LLM APIs and compute services on cost, latency, quality, reliability, and switching cost, then ranks them for a task and budget.', href: 'https://github.com/parvpatodia/TaskRoute' },
  { name: 'MediTrack', line: 'Equipment tracking with visual-memory AI for semantic search over surveillance footage. Memories.ai hackathon.', href: 'https://github.com/parvpatodia/MediTrack' },
  { name: 'CRPO', line: 'Contrastive reasoning prompt optimization across math, reasoning, fact verification, and code.', href: 'https://github.com/parvpatodia/CRPO-Cross-Domain-Optimization' }
];

export const experience = [
  { role: 'Robotic Manipulation Intern', org: 'RAI Institute', where: '', when: 'from Jan 2027', note: 'Joining in January 2027 to work on robotic manipulation.' },
  { role: 'Founder', org: 'Physical Hardware Intelligence (Φ)', where: 'San Jose', when: 'Jun 2026 – now', note: 'One of four founders of the robotics group at Northeastern Silicon Valley (faculty sponsor Prof. Ilmi Yoon). I started and wrote most of Phi Studio, work on VLAs and RL for the SO-ARM101, co-host the Φ podcast, and was on the team that placed 7th of 88 in Robocurve\'s benchmark.', href: '/work/phi' },
  { role: 'Career Peer Advisor', org: 'Northeastern University', where: 'San Jose', when: 'Aug 2026 – now', note: 'Advise graduate students on resumes, LinkedIn, and interviews, specializing in research and data analytics.' },
  { role: 'Graduate TA, Foundations of AI', org: 'Northeastern University', where: 'San Jose', when: 'Jan – Apr 2026', note: 'Weekly office hours for 30+ students on model reasoning, debugging, and ML evaluation; designed assignments.' },
  { role: 'Senior Officer, Site Reliability', org: 'United Overseas Bank', where: 'Singapore', when: 'Jul 2024 – Jun 2025', note: 'Monitored production banking infrastructure with GENEOS, improving incident visibility by 30%; ran scalability checks across AWS and VMware.' },
  { role: 'Autonomous Vehicle Test Engineer', org: 'Venti Technologies', where: 'Singapore', when: 'Jun – Aug 2023', note: 'Tested autonomous prime movers at a Singapore port. Designed 15+ edge-case scenarios that, with the engineering team, surfaced 4 safety-critical perception defects; cut testing cycle time by 15%.' },
  { role: 'Advanced Manufacturing Consultant Intern', org: 'TÜV SÜD', where: 'Singapore', when: 'Jul – Dec 2022', note: 'Developed automation solutions with mobile industrial robots for clients weighing Industry 4.0 adoption, working with clients in Italy, Spain, and Abu Dhabi.' },
  { role: 'Digital Service Intern', org: 'Johnson Controls', where: 'Singapore', when: 'May – Jul 2022', note: 'Troubleshot networks and QA for smart-building projects; reported on 50+ connected devices.' },
  { role: 'Assistant Resource Personnel (intern)', org: 'A*STAR', where: 'Singapore', when: 'Jun – Aug 2021', note: 'Built CAD models and 3D-printed robotic gripper prototypes, and tested collaborative gripper components.' }
];

export const leadership = [
  { role: 'Director of Event Operations', org: 'Google Developer Student Club, NTU', when: 'Sep 2022 – Aug 2023' },
  { role: 'Projects Head', org: 'NTU MAE Club', when: 'Sep 2021 – May 2022' }
];

export const education = [
  { school: 'Northeastern University', degree: 'M.S. Artificial Intelligence', when: '2025 – 2027', note: 'GPA 3.92. Fall 2026: Computational Robotics (MuSHR, ROS) and the AI Capstone, on RL fine-tuning of VLA policies.' },
  { school: 'Nanyang Technological University', degree: 'B.E. Mechanical Engineering, minor in Computing & Data Analysis', when: '2020 – 2024', note: 'Final-year project on drivetrain condition monitoring earned an FYP Research Award.' }
];

export const writing = [
  { title: 'SmolVLA, explained from the ground up', meta: 'Φ blog · 2026', href: 'https://physical-hardware-intelligence.github.io/blog/smolvla-explained.html' },
  { title: 'When Multimodality Doesn\'t Help: A Diagnostic of Diffusion Planners on nuPlan Closed-Loop', meta: 'MS research write-up · 2026 · not peer-reviewed', href: 'https://github.com/parvpatodia/av-policy-lab/blob/frontier-upgrade/docs/frontier/PAPER.md' },
  { title: 'Next generation e-drivetrain for automated mobile robot, part I: condition monitoring', meta: 'NTU final-year project · DR-NTU · 2024 · FYP Research Award', href: 'https://hdl.handle.net/10356/177667' }
];

export const stack = [
  { k: 'languages', v: 'Python, C++, TypeScript, SQL, MATLAB' },
  { k: 'ml', v: 'PyTorch, Transformers, DDPM / DDIM, scikit-learn, OpenCV, MediaPipe' },
  { k: 'robot learning', v: 'LeRobot, ACT, Diffusion Policy, SmolVLA, π0 / π0.5, PPO, SAC' },
  { k: 'simulation', v: 'MuJoCo, Isaac Lab, nuPlan, OpenSim, ROS / RViz' },
  { k: 'infra', v: 'SLURM / HPC (A100), Hugging Face, Docker, AWS, GCP, FastAPI, React' }
];
