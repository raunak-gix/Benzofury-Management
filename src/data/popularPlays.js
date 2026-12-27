/* Pure static Tactical Playbook plays */

export const POPULAR_PLAYS = [
      {
        id: 'pb-third-man',
        name: 'Tiki-Taka Third-Man Run',
        category: 'Build-Up',
        summary: 'Bounce pass through the striker unlocks an advancing midfielder running behind the defence.',
        steps: [
          'CB drills a crisp vertical pass into the dropping ST.',
          'ST lays off first-time to the CM arriving at pace.',
          'CM slides the through-ball to the third-man runner attacking the box.',
        ],
        frames: [
          { ball: { x: 50, y: 74 }, spots: [{ x: 50, y: 90 }, { x: 25, y: 74 }, { x: 50, y: 76 }, { x: 75, y: 74 }, { x: 38, y: 60 }, { x: 62, y: 60 }, { x: 18, y: 46 }, { x: 50, y: 48 }, { x: 82, y: 46 }, { x: 50, y: 34 }, { x: 50, y: 20 }] },
          { ball: { x: 50, y: 34 }, spots: [{ x: 50, y: 88 }, { x: 28, y: 68 }, { x: 50, y: 68 }, { x: 72, y: 68 }, { x: 40, y: 50 }, { x: 60, y: 46 }, { x: 20, y: 32 }, { x: 52, y: 38 }, { x: 80, y: 30 }, { x: 58, y: 26 }, { x: 50, y: 32 }] },
          { ball: { x: 58, y: 14 }, spots: [{ x: 50, y: 86 }, { x: 28, y: 64 }, { x: 50, y: 64 }, { x: 72, y: 64 }, { x: 42, y: 46 }, { x: 60, y: 34 }, { x: 24, y: 20 }, { x: 48, y: 26 }, { x: 78, y: 18 }, { x: 60, y: 13 }, { x: 46, y: 18 }] },
        ],
      },
      {
        id: 'pb-wing-cutback',
        name: 'Wing Overload & Cutback',
        category: 'Attacking',
        summary: 'Overload one flank to drag defenders out, then pull a low cutback across the penalty spot.',
        steps: [
          'Switch play quickly to isolate the wide runner 1v1.',
          'Overlap outside the fullback to drive to the byline.',
          'Cut the ball back to the penalty spot for the late CAM finish.',
        ],
        frames: [
          { ball: { x: 42, y: 52 }, spots: [{ x: 50, y: 90 }, { x: 24, y: 74 }, { x: 50, y: 76 }, { x: 76, y: 74 }, { x: 38, y: 58 }, { x: 62, y: 58 }, { x: 16, y: 44 }, { x: 50, y: 46 }, { x: 86, y: 44 }, { x: 56, y: 32 }, { x: 48, y: 20 }] },
          { ball: { x: 88, y: 20 }, spots: [{ x: 50, y: 88 }, { x: 28, y: 66 }, { x: 52, y: 66 }, { x: 76, y: 56 }, { x: 42, y: 50 }, { x: 68, y: 40 }, { x: 28, y: 26 }, { x: 58, y: 28 }, { x: 90, y: 18 }, { x: 62, y: 18 }, { x: 46, y: 14 }] },
          { ball: { x: 54, y: 19 }, spots: [{ x: 50, y: 86 }, { x: 30, y: 64 }, { x: 52, y: 64 }, { x: 74, y: 52 }, { x: 44, y: 46 }, { x: 66, y: 36 }, { x: 34, y: 16 }, { x: 54, y: 20 }, { x: 90, y: 10 }, { x: 58, y: 12 }, { x: 44, y: 10 }] },
        ],
      },
      {
        id: 'pb-counter-blitz',
        name: 'Counter-Attack Blitz',
        category: 'Attacking',
        summary: 'Direct transition in 3 passes after winning the ball deep before the opponent recovers shape.',
        steps: [
          'Win possession inside the defensive third and look forward instantly.',
          'Hit the striker early while both wide players explode into the channels.',
          'Attack the box 3v2 for a high-probability first-time shot.',
        ],
        frames: [
          { ball: { x: 50, y: 74 }, spots: [{ x: 50, y: 92 }, { x: 28, y: 80 }, { x: 50, y: 82 }, { x: 72, y: 80 }, { x: 40, y: 72 }, { x: 60, y: 72 }, { x: 20, y: 62 }, { x: 50, y: 60 }, { x: 80, y: 62 }, { x: 50, y: 52 }, { x: 50, y: 42 }] },
          { ball: { x: 50, y: 36 }, spots: [{ x: 50, y: 88 }, { x: 30, y: 70 }, { x: 50, y: 72 }, { x: 70, y: 70 }, { x: 42, y: 56 }, { x: 58, y: 56 }, { x: 18, y: 34 }, { x: 50, y: 40 }, { x: 82, y: 34 }, { x: 50, y: 32 }, { x: 50, y: 22 }] },
          { ball: { x: 46, y: 14 }, spots: [{ x: 50, y: 84 }, { x: 32, y: 64 }, { x: 50, y: 64 }, { x: 68, y: 64 }, { x: 42, y: 46 }, { x: 58, y: 46 }, { x: 28, y: 16 }, { x: 50, y: 24 }, { x: 72, y: 16 }, { x: 46, y: 12 }, { x: 58, y: 14 }] },
        ],
      },
      {
        id: 'pb-gegenpress',
        name: 'High Gegenpress Trap',
        category: 'Pressing',
        summary: 'Pin the opponent on one touchline, cut off the back-pass, and swarm for a quick turnover.',
        steps: [
          'Curve the striker run to block the switch across to the far CB.',
          'Force the pass wide into the fullback — that is the pressing trigger.',
          'Nearest winger, CM, and ball-side defender trap the carrier 3v1.',
        ],
        frames: [
          { ball: { x: 50, y: 24 }, spots: [{ x: 50, y: 84 }, { x: 26, y: 64 }, { x: 50, y: 66 }, { x: 74, y: 64 }, { x: 38, y: 50 }, { x: 62, y: 50 }, { x: 24, y: 36 }, { x: 50, y: 38 }, { x: 76, y: 36 }, { x: 50, y: 28 }, { x: 50, y: 18 }] },
          { ball: { x: 82, y: 26 }, spots: [{ x: 50, y: 82 }, { x: 38, y: 60 }, { x: 56, y: 62 }, { x: 78, y: 52 }, { x: 48, y: 46 }, { x: 68, y: 38 }, { x: 40, y: 34 }, { x: 60, y: 32 }, { x: 86, y: 24 }, { x: 68, y: 22 }, { x: 64, y: 15 }] },
          { ball: { x: 74, y: 20 }, spots: [{ x: 50, y: 82 }, { x: 36, y: 58 }, { x: 54, y: 58 }, { x: 76, y: 46 }, { x: 48, y: 42 }, { x: 68, y: 30 }, { x: 34, y: 26 }, { x: 56, y: 24 }, { x: 82, y: 18 }, { x: 66, y: 16 }, { x: 52, y: 12 }] },
        ],
      },
      {
        id: 'pb-false-9',
        name: 'False-9 Diamond Rotation',
        category: 'Build-Up',
        summary: 'Striker drops deep to drag the CB away while wide forwards cut diagonally inside.',
        steps: [
          'ST drops toward the centre circle inviting a CB to follow.',
          'Both wide runners immediately sprint diagonally behind the vacated CB zone.',
          'Quick lay-off into the CAM unlocks the split pass into either channel.',
        ],
        frames: [
          { ball: { x: 50, y: 58 }, spots: [{ x: 50, y: 90 }, { x: 24, y: 76 }, { x: 50, y: 78 }, { x: 76, y: 76 }, { x: 38, y: 60 }, { x: 62, y: 60 }, { x: 14, y: 42 }, { x: 50, y: 46 }, { x: 86, y: 42 }, { x: 50, y: 32 }, { x: 50, y: 18 }] },
          { ball: { x: 50, y: 42 }, spots: [{ x: 50, y: 88 }, { x: 26, y: 70 }, { x: 50, y: 72 }, { x: 74, y: 70 }, { x: 38, y: 54 }, { x: 62, y: 54 }, { x: 26, y: 28 }, { x: 58, y: 38 }, { x: 74, y: 28 }, { x: 46, y: 40 }, { x: 50, y: 42 }] },
          { ball: { x: 68, y: 14 }, spots: [{ x: 50, y: 86 }, { x: 28, y: 66 }, { x: 50, y: 68 }, { x: 72, y: 66 }, { x: 40, y: 50 }, { x: 60, y: 48 }, { x: 36, y: 14 }, { x: 54, y: 26 }, { x: 68, y: 13 }, { x: 44, y: 28 }, { x: 50, y: 32 }] },
        ],
      },
      {
        id: 'pb-inverted-box',
        name: 'Inverted Fullback Box',
        category: 'Build-Up',
        summary: 'Tuck a wide defender beside the CDM to create a 3-2 rest defence and dominate the middle.',
        steps: [
          'Ball-side wide defender steps inside to form a 2-man pivot with CDM.',
          'Attacking midfielders push high into the two half-spaces.',
          'Wingers pin the touchline so a sharp pass slices right between the lines.',
        ],
        frames: [
          { ball: { x: 38, y: 70 }, spots: [{ x: 50, y: 90 }, { x: 20, y: 76 }, { x: 50, y: 78 }, { x: 80, y: 76 }, { x: 38, y: 60 }, { x: 62, y: 60 }, { x: 14, y: 46 }, { x: 50, y: 46 }, { x: 86, y: 46 }, { x: 50, y: 34 }, { x: 50, y: 20 }] },
          { ball: { x: 42, y: 54 }, spots: [{ x: 50, y: 88 }, { x: 38, y: 60 }, { x: 50, y: 74 }, { x: 74, y: 72 }, { x: 28, y: 72 }, { x: 62, y: 60 }, { x: 12, y: 34 }, { x: 38, y: 36 }, { x: 88, y: 34 }, { x: 62, y: 36 }, { x: 50, y: 18 }] },
          { ball: { x: 62, y: 28 }, spots: [{ x: 50, y: 86 }, { x: 38, y: 56 }, { x: 50, y: 70 }, { x: 74, y: 68 }, { x: 28, y: 68 }, { x: 62, y: 56 }, { x: 18, y: 22 }, { x: 40, y: 24 }, { x: 84, y: 22 }, { x: 62, y: 26 }, { x: 50, y: 12 }] },
        ],
      },
      {
        id: 'pb-near-post-corner',
        name: 'Near-Post Flick Corner',
        category: 'Set-Piece',
        summary: 'Fast outswinging delivery to the near post flicked across the face of goal for a back-post finish.',
        steps: [
          'Stack 3 runners around the penalty spot with 1 holding on the edge.',
          'Sprint runner attacks the near corner of the 6-yard box at the kick.',
          'Glancing flick across goal finds the back-post runner tapping in.',
        ],
        frames: [
          { ball: { x: 93, y: 5 }, spots: [{ x: 50, y: 86 }, { x: 34, y: 58 }, { x: 66, y: 58 }, { x: 50, y: 42 }, { x: 91, y: 7 }, { x: 46, y: 22 }, { x: 54, y: 22 }, { x: 50, y: 28 }, { x: 62, y: 20 }, { x: 38, y: 20 }, { x: 50, y: 16 }] },
          { ball: { x: 60, y: 10 }, spots: [{ x: 50, y: 86 }, { x: 34, y: 56 }, { x: 66, y: 56 }, { x: 50, y: 40 }, { x: 88, y: 10 }, { x: 42, y: 14 }, { x: 58, y: 11 }, { x: 50, y: 22 }, { x: 62, y: 14 }, { x: 38, y: 12 }, { x: 48, y: 10 }] },
          { ball: { x: 40, y: 9 }, spots: [{ x: 50, y: 86 }, { x: 34, y: 56 }, { x: 66, y: 56 }, { x: 50, y: 40 }, { x: 84, y: 14 }, { x: 40, y: 9 }, { x: 56, y: 10 }, { x: 50, y: 18 }, { x: 58, y: 13 }, { x: 36, y: 10 }, { x: 46, y: 9 }] },
        ],
      },
      {
        id: 'pb-short-fk',
        name: 'Quick Short Free Kick',
        category: 'Set-Piece',
        summary: 'Dummy over the ball freezes the wall while a disguise pass releases the runner round the side.',
        steps: [
          'Two takers stand over the ball; one fakes shooting and sprints past the wall.',
          'Second taker clips a disguised slide pass into the runner\'s stride.',
          'Hit low across the keeper or square to the crashing striker.',
        ],
        frames: [
          { ball: { x: 46, y: 30 }, spots: [{ x: 50, y: 88 }, { x: 32, y: 58 }, { x: 68, y: 58 }, { x: 50, y: 48 }, { x: 44, y: 33 }, { x: 50, y: 33 }, { x: 28, y: 22 }, { x: 72, y: 22 }, { x: 64, y: 18 }, { x: 42, y: 16 }, { x: 54, y: 15 }] },
          { ball: { x: 34, y: 22 }, spots: [{ x: 50, y: 88 }, { x: 32, y: 56 }, { x: 68, y: 56 }, { x: 50, y: 46 }, { x: 34, y: 21 }, { x: 48, y: 31 }, { x: 24, y: 16 }, { x: 70, y: 18 }, { x: 60, y: 14 }, { x: 46, y: 12 }, { x: 52, y: 11 }] },
          { ball: { x: 48, y: 10 }, spots: [{ x: 50, y: 88 }, { x: 32, y: 56 }, { x: 68, y: 56 }, { x: 50, y: 46 }, { x: 36, y: 16 }, { x: 48, y: 26 }, { x: 28, y: 12 }, { x: 68, y: 14 }, { x: 58, y: 10 }, { x: 48, y: 10 }, { x: 44, y: 8 }] },
        ],
      },
    ];
