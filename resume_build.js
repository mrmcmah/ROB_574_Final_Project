const fs = require("fs");
const {
  Document, Packer, Paragraph, TextRun, TabStopType, BorderStyle,
  LevelFormat, ExternalHyperlink, AlignmentType,
} = require("docx");

const FONT = "Calibri";
const ACCENT = "1F3A5F";
const MUTED = "555555";
const BODY = 21; // 10.5 pt
const PAGE_W = 12240, MARGIN_X = 864, MARGIN_Y = 792;
const RIGHT = PAGE_W - 2 * MARGIN_X;

const t = (text, o = {}) => new TextRun({ text, font: FONT, size: BODY, ...o });

function section(title) {
  return new Paragraph({
    spacing: { before: 160, after: 60 },
    keepNext: true,
    border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: ACCENT, space: 1 } },
    children: [t(title.toUpperCase(), { bold: true, size: 23, color: ACCENT, characterSpacing: 30 })],
  });
}

// "Org — Role" left, "Place · Dates" right
function entry(org, role, right, opts = {}) {
  const kids = [t(org, { bold: true })];
  if (role) kids.push(t("  |  " + role, { italics: true }));
  kids.push(t("\t" + right, { color: MUTED }));
  return new Paragraph({
    spacing: { before: opts.first ? 40 : 100, after: 20 },
    keepNext: true,
    tabStops: [{ type: TabStopType.RIGHT, position: RIGHT }],
    children: kids,
  });
}

// bullet; accepts string or array of [text, opts]
function b(content) {
  const runs = typeof content === "string"
    ? [t(content)]
    : content.map(([s, o]) => t(s, o || {}));
  return new Paragraph({
    numbering: { reference: "dot", level: 0 },
    spacing: { before: 0, after: 15 },
    children: runs,
  });
}

function line(runs, opts = {}) {
  return new Paragraph({
    spacing: { before: opts.before ?? 0, after: opts.after ?? 20 },
    keepNext: opts.keepNext,
    tabStops: [{ type: TabStopType.RIGHT, position: RIGHT }],
    indent: opts.indent ? { left: opts.indent } : undefined,
    children: runs,
  });
}

const link = (text, url) => new ExternalHyperlink({
  link: url, children: [t(text, { color: ACCENT })],
});

const children = [
  // ---------- Header ----------
  new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { after: 0 },
    children: [t("Mason R. McMahon", { bold: true, size: 40, color: ACCENT })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { after: 40 },
    children: [t("ROBOTICS ENGINEER  ·  AUTONOMOUS SYSTEMS  ·  EMBEDDED & CONTROLS", { size: 19, color: MUTED, characterSpacing: 20 })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { after: 80 },
    children: [
      link("mrmcmah@umich.edu", "mailto:mrmcmah@umich.edu"), t("   ·   "),
      link("github.com/mrmcmah", "https://github.com/mrmcmah"), t("   ·   "),
      t("LinkedIn: Mason McMahon"),
    ],
  }),
  new Paragraph({
    spacing: { after: 40 },
    children: [t(
      "Robotics engineer who builds autonomy from the circuit board up: embedded firmware and custom PCBs, vehicle " +
      "control, state estimation, navigation without GPS, multi-robot coordination, and simulation-driven testing. " +
      "Experience spans aerial and ground robots, four industry and research internships, and an M.S. in Electrical " +
      "& Computer Engineering (Robotics) from the University of Michigan.")],
  }),

  // ---------- Experience ----------
  section("Professional Experience"),
  entry("Firefly Drone Shows / Swarm Defense", "Software Intern", "Auburn Hills, MI  ·  May 2026 – Present", { first: true }),
  b("Designed and implemented low-cost navigation systems that keep autonomous quadcopters flying without GPS"),
  b("Architected a precision-landing system for quadcopters"),
  b("Designed and implemented a computer-vision tracking system for drone light shows"),

  entry("Perot Jain TechLab × Blueflite", "Student Team Lead", "Ann Arbor, MI  ·  Jan 2026 – Dec 2026"),
  b("Led a two-semester team of undergraduate and graduate engineers building a digital twin of industry partner " +
    "Blueflite's ~21 kg, 8-motor tilt-rotor VTOL"),
  b("Built the PX4 + Gazebo SITL model as a multi-container Docker setup with GPU/X11 passthrough and QGroundControl " +
    "access; hover, nacelle tilt and transition all fly in simulation"),
  b("Validated the model against real flight logs: refit motor coefficients and mass properties, merged an electrical " +
    "motor-power model, and automated SITL mission flights to compare simulated and measured power"),
  b("Added a lidar sensor model and test routes in an Mcity digital-twin world; delivered weekly partner presentations, " +
    "a flight-test safety plan and hand-off documentation"),

  entry("Matrix Research", "Computer Engineering Intern", "Dayton, OH  ·  Aug 2024 – Aug 2025"),
  b("Built a software-in-the-loop multi-vehicle simulation (N PX4 SITL instances in Gazebo, spawned from a CSV config) used " +
    "as a test pipeline for payloads, flight patterns and operating modes"),
  b("Wrote a MAVSDK ground station for leader–follower formation flight: the leader takes joystick velocity commands and " +
    "each follower tracks the leader's GPS position and yaw plus its own NED offset"),
  b("Moved the same code to hardware with one SiK telemetry-radio pair and one MAVSDK server per vehicle, and live-tested " +
    "it on Holybro X500 quadcopters"),

  entry("Air Force Institute of Technology", "Research Intern", "Dayton, OH  ·  May 2024 – Aug 2024"),
  b("Applied machine-learning techniques to existing radar sensing platforms, working with an outside engineering team"),

  entry("Honeywell Aerospace", "Engineering Intern", "Torrance, CA  ·  May 2023 – Aug 2023"),
  b("Supported development and test of an aircraft power and thermal management system alongside test-stand engineers"),
  b("Led procedure changes and automated previously manual test-data collection and allocation for internal review and verification"),

  entry("Wright State University", "Student Software Developer & Systems Admin", "Dayton, OH  ·  Aug 2022 – May 2024"),
  b("Built check-in, MOSS plagiarism-check and file-cleanup features for the college's faculty–student Discord bot"),
  b("Administered the research HPC cluster and maintained computer systems across the College of Engineering"),

  // ---------- Research & Independent ----------
  section("Research"),
  entry("Swashplateless Rotor Control", "Honors Independent Study, Wright State", "Aug 2024 – May 2025", { first: true }),
  b("Achieved cyclic pitch and roll on a single-motor rotor with no swashplate by modulating motor duty cycle within " +
    "each revolution; skewed lead-lag hinges turn the speed changes into cyclic blade pitch"),
  b("Wrote Arduino Mega firmware with interrupt-driven PWM capture from a flight controller and AS5600 rotor-angle " +
    "sensing; designed the rotor head in Fusion 360"),
  b("Demonstrated cyclic control at low throttle and documented in a white paper the vibration failure mode at higher " +
    "throttle, with damping and miniaturization as next steps"),


  // ---------- Team / course ----------
  section("Engineering Projects"),
  entry("Fireline Lifeline: Wearable Mesh Tracker for Wildland Firefighters", "EECS 473, 5-person team", "Fall 2026", { first: true }),
  b("Wearable LoRa mesh node that relays each firefighter's GPS position and temperature hop by hop to a vehicle base " +
    "node feeding a TAK map, with no cell or internet coverage"),
  b("Wrote the team's Meshtastic firmware fork: a custom ESP32-S3 board target, factory configuration compiled into the " +
    "binary from YAML, panic-button wake from light sleep, and telemetry intervals under 60 s"),
  b("Brought up the custom KiCad PCB (ESP32-S3, Wio-SX1262, u-blox MAX-M10S, LiFePO4 charger, boost → LDO supply) " +
    "and wrote the flash and configuration scripts for the node fleet"),
  b("Gathered requirements from Michigan DNR, BC Wildfire Service and French firefighters"),

  entry("Autonomous Mobile Robot & Multi-Robot Warehouse", "ROB 550 / ROB 516", "Winter 2026"),
  b("ROS 2 robot with PID + feedforward wheel control, gyrodometry, 2D LiDAR SLAM, Monte Carlo localization and A*; " +
    "added AprilTag visual servoing and a servo-actuated 3D-printed forklift that picks up pallets"),
  b("Self-proposed 3-tier warehouse fleet controller: mTSP task allocation, 8-connected A* and CBF-QP collision avoidance"),

  entry("Sub-250 g Tailsitter Flight Control", "ROB 574", "Fall 2026"),
  b("Wrote a custom PX4 attitude-control module for the 2-motor, 2-elevon CA320T tailsitter, with elevon gains " +
    "scheduled on throttle and pitch because elevon authority depends on propwash and airspeed; validated in PX4 SIH"),
  b("Built the 3D-printed airframe on a MicoAir H743 and ran propeller thrust/torque sweeps; earlier wrote a cascaded " +
    "rate → attitude → position controller as a PX4 module and flew it on a quadcopter"),

  entry("Secure Image Recognition & RF Link", "WSU senior capstone", "Sep 2024 – Apr 2025"),
  b("USB-to-web pipeline: YOLO object detection and cropping, encryption, and nRF24L01 RF transmission to a Flask web server"),
  b("Wrote the RF transceiver, image reassembly, encryption, image recognition and main driver"),

  entry("Hackathons", "Wright State Make-It-Wright", "2023, 2025"),
  b("P.A.W.S. (2025): Arduino microphone capture feeding a spectrogram model that classifies a cat's meows by mood; Dockerized GUI"),
  b("Automatic Event Creation System (2023, 3rd of 14 teams): Python RFID pipeline turning tag reads into XML events and database records"),

  // ---------- Education ----------
  section("Education"),
  entry("University of Michigan", "M.S. Electrical & Computer Engineering, Robotics", "Ann Arbor, MI  ·  Dec 2026", { first: true }),
  line([t("Advanced Embedded Systems · Control Systems · Robotic Systems Lab · Multi-Robot Systems · Advanced UAS", { color: MUTED })], { indent: 200 }),
  entry("Wright State University", "B.S. Computer Engineering, Cum Laude, Departmental Honors", "Dayton, OH  ·  May 2025"),
  line([t("IEEE Student Chapter Director of Activities · CECS Student Advisory Board · AI Research Group", { color: MUTED })], { indent: 200 }),
  entry("Zane State College", "A.A. and A.S.; Phi Theta Kappa Honor Society", "Zanesville, OH  ·  May 2021"),

  // ---------- Skills ----------
  section("Technical Skills"),
  ...[
    ["Languages", "C++, C, Python, MATLAB, Java, Bash"],
    ["Embedded", "KiCad PCB design and bring-up, ESP32, FreeRTOS, Arduino, Raspberry Pi, PlatformIO; UART, I2C, SPI, " +
      "CAN/DroneCAN, TCP/UDP; LoRa mesh and RF links"],
    ["Controls & estimation", "Cascaded PID, gain scheduling, EKF and sensor fusion, visual-inertial odometry, SLAM, Monte " +
      "Carlo localization, A*, CBF-QP collision avoidance, formation control, computer vision"],
    ["Robotics software", "ROS 2, PX4 (custom modules, uORB, SITL), Gazebo, MAVSDK/MAVLink, NuttX, Meshtastic, Betaflight"],
    ["Tools", "Linux, Docker, Git, Fusion 360, 3D printing, machine learning"],
    ["Certifications", "FAA Part 107 Remote Pilot (2022) · FCC Amateur Radio Technician, KE8BQL (2015, active)"],
  ].map(([k, v]) => line([t(k + ": ", { bold: true }), t(v)], { after: 25 })),
];

const doc = new Document({
  creator: "Mason McMahon",
  title: "Mason McMahon Resume",
  styles: { default: { document: { run: { font: FONT, size: BODY } } } },
  numbering: {
    config: [{
      reference: "dot",
      levels: [{
        level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 300, hanging: 180 } }, run: { color: ACCENT } },
      }],
    }],
  },
  sections: [{
    properties: {
      page: {
        size: { width: PAGE_W, height: 15840 },
        margin: { top: MARGIN_Y, bottom: MARGIN_Y, left: MARGIN_X, right: MARGIN_X },
      },
    },
    children,
  }],
});

Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(process.argv[2], buf);
  console.log("wrote", process.argv[2]);
});
