// Every number of the player in one place. Metres, seconds, radians.
export const TUNE = {
  radius: 0.32, tall: 1.8, short: 1.15, eyeTall: 1.65, eyeShort: 1.02,
  walk: 4.2, sprint: 6.4, crouch: 2.2, aim: 2.7, down: 0.9, back: 0.86,
  /** Metres per second gained in a second. */
  ground: 46, stop: 38, air: 11,
  gravity: 19, jump: 5.9, fall: 30,
  /** Still allowed to jump this long after the edge, and a press this early still counts. */
  coyote: 0.1, early: 0.12,
  step: 0.42, stick: 0.45,
  sprintFor: 4, sprintBack: 3.2, sprintLow: 0.18, crouchTime: 0.17,
  health: 100, ironbelly: 200, regenWait: 3, regenTime: 1,
  seaLegsFor: 8, seaLegsSpeed: 1.12,
  /** Second Wind: on the floor, then safe while getting up. */
  downFor: 2.6, graceFor: 1.6,
  strideWalk: 0.78, strideSprint: 1.15, strideCrouch: 0.62,
  pitchMax: 1.52,
  /** The most that shots may pull the picture closer, as a share. */
  punchMost: 0.06,
}
