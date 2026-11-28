/*
 * Every tunable number of the simulation in one place. Units: metres, seconds, radians.
 * The object is mutable on purpose so that balance tools and tests can change values.
 */
export const TUNING = {
  skater: {
    radius: 0.4,
    /** top speed without / with sprint (m/s) */
    topSpeed: 8.2,
    sprintSpeed: 9.4,
    /** thrust at standstill (m/s2); falls off linearly to (1 - accelTaper) at top speed */
    accel: 6.6,
    sprintAccel: 7.8,
    accelTaper: 0.62,
    /** edge grip: lateral speed is removed with at most this much (m/s2); turn rate = aLat / speed */
    aLat: 9.5,
    turnRateMax: 14,
    /** power turn: input more than this off the heading turns faster while scrubbing speed */
    powerTurnAngle: 1.05,
    powerTurnBoost: 1.35,
    powerTurnScrub: 3.5,
    /** glide drag = glideA + glideB * v^2 (m/s2) */
    glideA: 0.3,
    glideB: 0.006,
    /** extra deceleration when the stick is released */
    passiveBrake: 1.6,
    /** deceleration when faster than the stick asks for */
    overspeedBrake: 4.5,
    /** hockey stop */
    stopDecel: 10.5,
    stopMinSpeed: 2.5,
    stopEndSpeed: 0.8,
    /** cosine of the angle between input and velocity below which a hockey stop starts (about 135 deg) */
    stopCos: -0.7,
    stopRampRate: 9,
    stopEventLevel: 0.5,
    facingRate: 9,
    aimRate: 16,
    carrierSpeedMul: 0.95,
    backwardSpeedMul: 0.8,
    /** stamina per second */
    staminaDrain: 1 / 16,
    staminaRecover: 1 / 25,
    staminaResume: 0.2,
    boardRestitution: 0.1,
    /** share of the overlap removed per tick when two skaters overlap */
    separation: 0.5,
    inputDeadzone: 0.08,
  },
  puck: {
    /** deceleration while sliding on the ice (m/s2) */
    iceFriction: 1.2,
    /** quadratic drag (1/m): sliding and in the air */
    slideDrag: 0.0018,
    airDrag: 0.004,
    gravity: 9.81,
    iceBounce: 0.3,
    /** vertical speed below which the puck stays on the ice */
    iceSettle: 0.6,
    boardRestitution: 0.55,
    boardTangent: 0.9,
    postRestitution: 0.6,
    netOutsideRestitution: 0.2,
    /** drag inside the net (1/s) */
    netDrag: 12,
    /** longest substep as a fraction of the puck radius */
    substepRadii: 0.8,
    maxSubsteps: 48,
    /** slowest impact that emits a boards / post event */
    eventMinSpeed: 1,
  },
  stick: {
    /** blade point: distance in front of the body and offset to the forehand side */
    reach: 1.0,
    side: 0.32,
    /** stick-handling sway of the carried puck */
    swayAmp: 0.07,
    swayHz: 2.2,
    pickupRadius: 0.55,
    bodyPickupRadius: 0.7,
    pickupMaxRelSpeed: 14,
    pickupMaxHeight: 0.3,
    /** pickup assist for the receiver of a pass */
    assistRadius: 1.0,
    assistMaxRelSpeed: 28,
    /** seconds after a release during which the skater cannot pick the puck up again */
    releaseCooldown: 0.4,
    receiveDur: 0.25,
    /** v0 strip: an opponent this close to the carried puck knocks it loose with this chance per second */
    stripRange: 0.9,
    stripChance: 1.0,
    stripCooldown: 0.6,
  },
  shot: {
    /** SCHUSS held shorter than this = wrist shot */
    tapMax: 0.25,
    /** seconds of hold until charge = 1 */
    chargeTime: 0.7,
    wristMin: 22,
    wristMax: 30,
    slapMin: 30,
    slapMax: 42,
    followThrough: 0.3,
    /** aim assist 0..1 (0 = off, 1 = strong: inside the cone the shot goes to the best opening, the stick only picks the side) */
    aimAssist: 1,
    /** the assist only acts when the raw direction is within this angle of the goal */
    assistCone: 1.0,
    /** distance of the corner targets from the posts */
    cornerInset: 0.3,
    /** how strongly the stick direction picks the side (m of clearance per rad) */
    sideBias: 0.35,
    wristSigma: 0.015,
    slapSigma: 0.03,
    /** target height at the goal line: low + charge * rise, plus-minus jitter */
    heightLow: 0.1,
    heightRise: 0.85,
    heightJitter: 0.12,
    inputDeflect: 0.2,
  },
  pass: {
    cone: 0.75,
    fallbackCone: 1.4,
    speedBase: 8,
    speedPerMetre: 0.9,
    speedMin: 14,
    speedMax: 20,
    minDist: 1.5,
    maxDist: 32,
    actionDur: 0.25,
    /** seconds the pickup assist stays with the receiver */
    assistTime: 3,
  },
  goalie: {
    depthMin: 1.0,
    depthMax: 1.4,
    /** lateral speed limit (m/s) and tracking gain */
    speed: 3.0,
    trackGain: 8,
    /** lag of the perceived puck position (s) */
    trackLag: 0.1,
    facingRate: 6,
    /** reaction delay to a shot: base plus a random part (s) */
    reactBase: 0.15,
    reactJitter: 0.1,
    /** speed of the reaching limb (m/s): glove / pad */
    gloveSpeed: 5.5,
    padSpeed: 4.2,
    reachRadius: 0.2,
    /** error of the predicted crossing point (m) */
    predictNoise: 0.05,
    /** standing body: half width and height */
    standHalfW: 0.36,
    standH: 1.8,
    /** butterfly: pads flat on the ice, lower torso; drop time in seconds */
    flyHalfW: 0.68,
    flyPadH: 0.3,
    flyTorsoH: 1.1,
    flyDrop: 0.18,
    /** predicted puck height below which the goalie drops into the butterfly */
    flyBelow: 0.5,
    bodyHalfD: 0.28,
    /** a puck moving faster than this towards the goal is a shot */
    threatSpeed: 6,
    threatTime: 1.2,
    reboundRestitution: 0.28,
    reboundScatter: 4,
    /** chance that a glove save holds the puck */
    catchChance: 0.35,
    /** loose pucks slower than this within coverRange are covered */
    coverSpeed: 3.5,
    coverRange: 1.1,
    /** with no opponent within coverPressure of the puck the goalie plays it to a team-mate at clearSpeed */
    coverPressure: 4.5,
    clearSpeed: 11,
    /** a carried puck this close to the goalie is smothered */
    smotherRange: 0.7,
    saveHold: 0.5,
  },
  ai: {
    /** hysteresis when the chasing skater changes (m) */
    chaseHysteresis: 1.5,
    /** a loose puck is chased by a team-mate of a human after this many seconds */
    helpAfter: 2.5,
    shootRange: 13,
    slapChance: 0.35,
    /** carriers decide every this many seconds */
    decideEvery: 0.25,
    passChance: 0.45,
    pressureRange: 2.6,
    /** training partners keep the puck this long before they pass back or shoot */
    holdMin: 0.8,
    holdMax: 1.6,
    passBackChance: 0.6,
    /** a carrier that keeps the puck longer than this shoots or passes regardless */
    holdLimit: 5,
    arriveDist: 3,
    /** AI skaters start a hockey stop only above this speed (humans: skater.stopMinSpeed) */
    stopMinSpeed: 5,
  },
  match: {
    pregame: 1.5,
    faceoff: 1.0,
    goal: 2.5,
    whistle: 1.2,
    intermission: 3,
    /** height the puck is dropped from */
    dropHeight: 0.6,
    /** seconds the losing centre cannot touch the puck after the drop */
    faceoffLock: 0.7,
    /** control switches to another skater only if he is this much closer to the puck (m) */
    switchHysteresis: 1.5,
    switchMinTime: 0.4,
    /** a loose puck that rests longer than this is whistled dead */
    stuckTime: 12,
    stuckSpeed: 0.3,
  },
};

export type Tuning = typeof TUNING;
