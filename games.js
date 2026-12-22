// One entry per game, newest first. The first one gets the big spot.
// versions: extra links under the Play button, newest version first. Each is [label, link].
const GAMES = [
  {
    name: 'Heavy water',
    pitch: 'Surf a 56-foot wave by leaning, crouching and throwing your arms up in front of your webcam.',
    needs: 'Webcam, or arrow keys',
    play: 'heavy-water/',
    art: 'art/heavy-water.jpg',
    alt: 'A surfer in a red vest crossing the face of a huge green wave',
    versions: [['v1', 'heavy-water/v1/'], ['GitHub', 'https://github.com/choinker/choinker.github.io']],
  },
  {
    name: 'Dead Mileage',
    pitch: 'Drive an armored rig through a desert village overrun by the dead. Speed keeps you alive, fuel forces you to stop. Last until dawn.',
    needs: 'Computer with a keyboard or gamepad. Browser builds are solo.',
    play: 'dead-mileage-builds/',
    art: 'art/dead-mileage.jpg',
    alt: 'An armored rig driving across bright desert sand with zombies chasing it',
    versions: [['Pick a build', 'dead-mileage-builds/'], ['Store page mockup', 'dead-mileage-builds/store.html'], ['GitHub', 'https://github.com/choinker/dead-mileage-builds']],
  },
  {
    name: 'Last Stand at Fort Hollow',
    pitch: 'One musket among twenty militia. Hold four lines against the dead for five nights.',
    needs: 'Keyboard and mouse',
    play: 'the-last-stand-builds/',
    art: 'art/last-stand.jpg',
    alt: 'Title page of Last Stand at Fort Hollow in old printed lettering',
    versions: [['Pick a build', 'the-last-stand-builds/'], ['GitHub', 'https://github.com/choinker/the-last-stand-builds']],
  },
];
