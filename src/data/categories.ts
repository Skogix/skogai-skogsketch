import type { DifficultyConfig, DifficultyTier } from '../types/game';

export interface LookalikeCluster {
  id: string;
  name: string;
  visualSignature: string;
  adjacentClusters: string[];
  items: readonly string[];
}

export const LOOKALIKE_CLUSTERS: readonly LookalikeCluster[] = [
  {
    id: 'round-spheres',
    name: 'Round & Spherical Objects',
    visualSignature: 'Circular outlines with radial seams, stems, or concentric rings',
    adjacentClusters: ['vessels-cups', 'sweet-savory-foods', 'produce-fruits'],
    items: [
      'apple',
      'orange',
      'tomato',
      'peach',
      'baseball',
      'basketball',
      'soccer ball',
      'tennis ball',
      'moon',
      'sun',
      'clock',
      'compass',
      'cookie',
      'donut',
      'wheel',
    ],
  },
  {
    id: 'vessels-cups',
    name: 'Cups, Bowls & Vessels',
    visualSignature: 'Open rims, tapered bases, handles, and pouring spouts',
    adjacentClusters: ['round-spheres', 'furniture-home', 'sweet-savory-foods'],
    items: [
      'coffee mug',
      'teacup',
      'wine glass',
      'goblet',
      'chalice',
      'trophy',
      'vase',
      'bucket',
      'flowerpot',
      'bowl',
      'cauldron',
      'pitcher',
      'teapot',
      'bottle',
      'jar',
    ],
  },
  {
    id: 'architecture',
    name: 'Architecture & Shelters',
    visualSignature: 'Pitched roofs, gables, towers, and rectangular facades',
    adjacentClusters: ['furniture-home', 'vehicles-wheeled', 'time-symbols'],
    items: [
      'house',
      'cottage',
      'barn',
      'cabin',
      'castle',
      'church',
      'lighthouse',
      'windmill',
      'tent',
      'igloo',
      'doghouse',
      'birdhouse',
      'skyscraper',
      'pyramid',
      'pagoda',
    ],
  },
  {
    id: 'tools-blades',
    name: 'Long-Handled & Bladed Tools',
    visualSignature: 'Slender shafts paired with angled heads, teeth, or blades',
    adjacentClusters: ['instruments', 'time-symbols', 'tech-desk'],
    items: [
      'hammer',
      'axe',
      'hatchet',
      'pickaxe',
      'shovel',
      'rake',
      'broom',
      'mop',
      'sword',
      'dagger',
      'knife',
      'scissors',
      'wrench',
      'screwdriver',
      'saw',
    ],
  },
  {
    id: 'instruments',
    name: 'Stringed & Wind Instruments',
    visualSignature: 'Curved acoustic bodies, long necks, bells, and valves',
    adjacentClusters: ['tools-blades', 'vessels-cups', 'tech-desk'],
    items: [
      'guitar',
      'violin',
      'cello',
      'banjo',
      'ukulele',
      'harp',
      'piano',
      'trumpet',
      'saxophone',
      'trombone',
      'clarinet',
      'flute',
      'drum',
      'accordion',
      'tambourine',
    ],
  },
  {
    id: 'vehicles-wheeled',
    name: 'Wheeled & Tracked Vehicles',
    visualSignature: 'Circular tires anchored beneath boxy or spoked frames',
    adjacentClusters: ['boats-aircraft', 'architecture', 'tools-blades'],
    items: [
      'bicycle',
      'tricycle',
      'motorcycle',
      'scooter',
      'skateboard',
      'car',
      'truck',
      'bus',
      'van',
      'tractor',
      'train',
      'ambulance',
      'fire truck',
      'bulldozer',
      'forklift',
    ],
  },
  {
    id: 'boats-aircraft',
    name: 'Boats & Aircraft',
    visualSignature: 'Tapered hulls, triangular sails, wings, and fuselages',
    adjacentClusters: ['vehicles-wheeled', 'sea-creatures', 'birds-flyers'],
    items: [
      'sailboat',
      'canoe',
      'kayak',
      'rowboat',
      'yacht',
      'submarine',
      'ship',
      'airplane',
      'helicopter',
      'hot air balloon',
      'rocket',
      'blimp',
      'parachute',
      'kite',
      'paper airplane',
    ],
  },
  {
    id: 'mammals',
    name: 'Four-Legged Mammals',
    visualSignature: 'Quadruped silhouettes with pointed ears, snouts, and tails',
    adjacentClusters: ['birds-flyers', 'sea-creatures', 'botanicals'],
    items: [
      'cat',
      'dog',
      'fox',
      'wolf',
      'lion',
      'tiger',
      'horse',
      'zebra',
      'cow',
      'goat',
      'sheep',
      'pig',
      'deer',
      'giraffe',
      'elephant',
    ],
  },
  {
    id: 'birds-flyers',
    name: 'Birds & Winged Flyers',
    visualSignature: 'Beaks, feathered crests, spread wings, and symmetrical pairs',
    adjacentClusters: ['mammals', 'boats-aircraft', 'sea-creatures'],
    items: [
      'duck',
      'swan',
      'goose',
      'flamingo',
      'owl',
      'eagle',
      'parrot',
      'penguin',
      'chicken',
      'peacock',
      'bat',
      'butterfly',
      'dragonfly',
      'bee',
      'ladybug',
    ],
  },
  {
    id: 'sea-creatures',
    name: 'Sea Creatures & Shells',
    visualSignature: 'Streamlined fins, curling tentacles, spirals, and claws',
    adjacentClusters: ['birds-flyers', 'boats-aircraft', 'botanicals'],
    items: [
      'fish',
      'shark',
      'whale',
      'dolphin',
      'octopus',
      'squid',
      'jellyfish',
      'crab',
      'lobster',
      'seahorse',
      'starfish',
      'turtle',
      'snail',
      'clam',
      'stingray',
    ],
  },
  {
    id: 'botanicals',
    name: 'Trees, Leaves & Botanicals',
    visualSignature: 'Branching trunks, serrated crowns, radial petals, and stems',
    adjacentClusters: ['produce-fruits', 'vessels-cups', 'time-symbols'],
    items: [
      'tree',
      'pine tree',
      'palm tree',
      'cactus',
      'bush',
      'flower',
      'rose',
      'tulip',
      'sunflower',
      'daisy',
      'mushroom',
      'leaf',
      'clover',
      'acorn',
      'pinecone',
    ],
  },
  {
    id: 'sweet-savory-foods',
    name: 'Sweet & Savory Foods',
    visualSignature: 'Stacked layers, wedges, swirls, and frosted crowns',
    adjacentClusters: ['round-spheres', 'produce-fruits', 'vessels-cups'],
    items: [
      'pizza',
      'cake',
      'cupcake',
      'pie',
      'ice cream cone',
      'popsicle',
      'lollipop',
      'candy',
      'croissant',
      'pretzel',
      'bagel',
      'sandwich',
      'hamburger',
      'hot dog',
      'taco',
    ],
  },
  {
    id: 'produce-fruits',
    name: 'Vegetables & Fruits',
    visualSignature: 'Curved pods, ribbed lobes, leafy tops, and tapered roots',
    adjacentClusters: ['round-spheres', 'botanicals', 'sweet-savory-foods'],
    items: [
      'banana',
      'carrot',
      'corn',
      'pepper',
      'eggplant',
      'cucumber',
      'watermelon',
      'strawberry',
      'pineapple',
      'grapes',
      'cherry',
      'pear',
      'lemon',
      'pumpkin',
      'broccoli',
    ],
  },
  {
    id: 'apparel-footwear',
    name: 'Clothing, Hats & Footwear',
    visualSignature: 'Symmetrical sleeves, brims, L-shaped soles, and collars',
    adjacentClusters: ['tech-desk', 'furniture-home', 'vessels-cups'],
    items: [
      't-shirt',
      'jacket',
      'sweater',
      'dress',
      'pants',
      'shorts',
      'sock',
      'shoe',
      'boot',
      'high heel',
      'baseball cap',
      'top hat',
      'crown',
      'beanie',
      'sunglasses',
    ],
  },
  {
    id: 'furniture-home',
    name: 'Furniture & Household Gear',
    visualSignature: 'Boxy frames on four legs, shades, and upright silhouettes',
    adjacentClusters: ['architecture', 'tech-desk', 'vessels-cups'],
    items: [
      'chair',
      'armchair',
      'couch',
      'bed',
      'table',
      'desk',
      'bookshelf',
      'lamp',
      'floor lamp',
      'lantern',
      'candle',
      'mirror',
      'bathtub',
      'toilet',
      'door',
    ],
  },
  {
    id: 'tech-desk',
    name: 'Tech, Optics & Desk Items',
    visualSignature: 'Hinged rectangles, paired lenses, cords, and dials',
    adjacentClusters: ['apparel-footwear', 'furniture-home', 'tools-blades'],
    items: [
      'laptop',
      'television',
      'monitor',
      'camera',
      'telephone',
      'smartphone',
      'headphones',
      'microphone',
      'flashlight',
      'magnifying glass',
      'binoculars',
      'eyeglasses',
      'book',
      'envelope',
      'pencil',
    ],
  },
  {
    id: 'time-symbols',
    name: 'Time, Symbols & Weather',
    visualSignature: 'Iconic geometric emblems, hooked curves, and natural forces',
    adjacentClusters: ['round-spheres', 'tools-blades', 'botanicals'],
    items: [
      'hourglass',
      'stopwatch',
      'anchor',
      'key',
      'padlock',
      'bell',
      'umbrella',
      'diamond',
      'star',
      'lightning bolt',
      'cloud',
      'rainbow',
      'snowflake',
      'tornado',
      'volcano',
    ],
  },
];

export interface CategoryEntry {
  label: string;
  clusterId: string;
  clusterName: string;
}

export const ALL_CATEGORIES: readonly CategoryEntry[] = LOOKALIKE_CLUSTERS.flatMap((cluster) =>
  cluster.items.map((label) => ({
    label,
    clusterId: cluster.id,
    clusterName: cluster.name,
  }))
);

export const TOTAL_CATEGORY_COUNT = ALL_CATEGORIES.length; // 255

export const DIFFICULTY_CONFIGS: Record<DifficultyTier, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    roundSeconds: 25,
    poolSize: 14,
    sameClusterCount: 2,
    winThreshold: 50,
    scoreMultiplier: 1,
    description: 'Broad contrast pool (2 lookalikes + 11 distinct shapes) · 25s clock',
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    roundSeconds: 20,
    poolSize: 16,
    sameClusterCount: 7,
    winThreshold: 60,
    scoreMultiplier: 1.35,
    description: 'Balanced lookalike pool (7 cluster lookalikes + 8 neighbors) · 20s clock',
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    roundSeconds: 15,
    poolSize: 18,
    sameClusterCount: 14,
    winThreshold: 70,
    scoreMultiplier: 1.8,
    description: 'Tight silhouette pool (all 14 lookalikes + 3 close cousins) · 15s clock',
  },
};

function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function selectRoundTargets(count = 5): CategoryEntry[] {
  // Sample from distinct clusters so every 5-round match feels varied and fresh
  const chosenClusters = shuffleArray(LOOKALIKE_CLUSTERS).slice(0, count);
  return chosenClusters.map((cluster) => {
    const label = cluster.items[Math.floor(Math.random() * cluster.items.length)];
    return {
      label,
      clusterId: cluster.id,
      clusterName: cluster.name,
    };
  });
}

export function buildCandidatePool(targetLabel: string, difficulty: DifficultyTier): string[] {
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const cluster = LOOKALIKE_CLUSTERS.find((c) => c.items.includes(targetLabel));
  if (!cluster) {
    return shuffleArray(ALL_CATEGORIES.map((c) => c.label)).slice(0, cfg.poolSize);
  }

  const sameClusterOthers = shuffleArray(cluster.items.filter((item) => item !== targetLabel));
  const selectedSame = sameClusterOthers.slice(0, cfg.sameClusterCount);

  const neededRemaining = Math.max(0, cfg.poolSize - 1 - selectedSame.length);

  let distractorPool: string[] = [];
  if (difficulty === 'hard') {
    // Hard draws extra distractors strictly from visually adjacent clusters
    const adjacentItems = LOOKALIKE_CLUSTERS.filter((c) => cluster.adjacentClusters.includes(c.id)).flatMap(
      (c) => c.items
    );
    distractorPool = shuffleArray(adjacentItems);
  } else if (difficulty === 'medium') {
    // Medium mixes adjacent clusters with wider clusters
    const otherItems = LOOKALIKE_CLUSTERS.filter((c) => c.id !== cluster.id).flatMap((c) => c.items);
    distractorPool = shuffleArray(otherItems);
  } else {
    // Easy picks from non-adjacent clusters for unmistakable visual separation
    const distantItems = LOOKALIKE_CLUSTERS.filter(
      (c) => c.id !== cluster.id && !cluster.adjacentClusters.includes(c.id)
    ).flatMap((c) => c.items);
    distractorPool = shuffleArray(distantItems);
  }

  const selectedOthers = distractorPool
    .filter((item) => item !== targetLabel && !selectedSame.includes(item))
    .slice(0, neededRemaining);

  return shuffleArray([targetLabel, ...selectedSame, ...selectedOthers]);
}
