const https = require("https");
const { URL } = require("url");

// Sound data extracted from constants/sound.ts - only testing remote URLs
const soundsToTest = [
  {
    id: 3,
    name: "Air Conditioning",
    url: "https://nitefold.org/sounds/air-conditioning.mp3",
  },
  { id: 4, name: "Fan", url: "https://nitefold.org/sounds/fan.mp3" },
  { id: 5, name: "Fridge", url: "https://nitefold.org/sounds/fridge.mp3" },
  {
    id: 6,
    name: "Brown Noise",
    url: "https://nitefold.org/sounds/brown-noise.mp3",
  },
  {
    id: 7,
    name: "Pink Noise",
    url: "https://nitefold.org/sounds/pink-noise.mp3",
  },
  {
    id: 8,
    name: "Pink Noise Alt",
    url: "https://nitefold.org/sounds/pink-noise-alt.mp3",
  },
  {
    id: 9,
    name: "Pink Noise 2",
    url: "https://nitefold.org/sounds/pink-noise-2.mp3",
  },
  { id: 10, name: "Heater", url: "https://nitefold.org/sounds/heater.mp3" },
  {
    id: 11,
    name: "HVAC Vent",
    url: "https://nitefold.org/sounds/hvac-vent.mp3",
  },
  {
    id: 12,
    name: "Static Radio",
    url: "https://nitefold.org/sounds/static-radio.mp3",
  },
  {
    id: 13,
    name: "Alien Ambient",
    url: "https://nitefold.org/sounds/alien-ambient.mp3",
  },
  {
    id: 14,
    name: "Driving Rain",
    url: "https://nitefold.org/sounds/driving-rain.mp3",
  },
  {
    id: 15,
    name: "Rain on Tin Roof",
    url: "https://nitefold.org/sounds/rain-tin-roof.mp3",
  },
  {
    id: 16,
    name: "Ocean Swells",
    url: "https://nitefold.org/sounds/ocean-swells.mp3",
  },
  {
    id: 17,
    name: "Ocean Big Waves",
    url: "https://nitefold.org/sounds/ocean-waves-big.mp3",
  },
  {
    id: 18,
    name: "Beach Waves",
    url: "https://nitefold.org/sounds/beach-waves.mp3",
  },
  {
    id: 19,
    name: "Lake Waves",
    url: "https://nitefold.org/sounds/lake-waves.mp3",
  },
  { id: 20, name: "Storm", url: "https://nitefold.org/sounds/storm.mp3" },
  { id: 21, name: "Thunder", url: "https://nitefold.org/sounds/thunder.mp3" },
  { id: 22, name: "Wind", url: "https://nitefold.org/sounds/wind.mp3" },
  {
    id: 23,
    name: "Wind Howling",
    url: "https://nitefold.org/sounds/wind-howling.mp3",
  },
  { id: 24, name: "Birds", url: "https://nitefold.org/sounds/birds.mp3" },
  {
    id: 25,
    name: "Birds Rain Wind",
    url: "https://nitefold.org/sounds/birds-rain-wind.mp3",
  },
  { id: 26, name: "Forest", url: "https://nitefold.org/sounds/forest.mp3" },
  {
    id: 27,
    name: "Forest Leaves",
    url: "https://nitefold.org/sounds/forest-leaves.mp3",
  },
  {
    id: 28,
    name: "Forest Crickets Wind",
    url: "https://nitefold.org/sounds/forest-crickets-wind.mp3",
  },
  { id: 29, name: "Stream", url: "https://nitefold.org/sounds/stream.mp3" },
  {
    id: 30,
    name: "Sprinkler",
    url: "https://nitefold.org/sounds/sprinkler.mp3",
  },
  {
    id: 31,
    name: "Fireplace",
    url: "https://nitefold.org/sounds/fireplace.mp3",
  },
  {
    id: 32,
    name: "Wood Fire",
    url: "https://nitefold.org/sounds/wood-fire.mp3",
  },
  {
    id: 33,
    name: "Ferry at Sea",
    url: "https://nitefold.org/sounds/ferry-sea.mp3",
  },
  {
    id: 34,
    name: "Car Engine",
    url: "https://nitefold.org/sounds/car-engine.mp3",
  },
  {
    id: 35,
    name: "Car Bumpy",
    url: "https://nitefold.org/sounds/car-bumpy.mp3",
  },
  { id: 36, name: "Car Roof", url: "https://nitefold.org/sounds/car-roof.mp3" },
  {
    id: 37,
    name: "City Traffic",
    url: "https://nitefold.org/sounds/city-traffic.mp3",
  },
  {
    id: 38,
    name: "City Traffic Light",
    url: "https://nitefold.org/sounds/city-traffic-light.mp3",
  },
  {
    id: 39,
    name: "Highway Traffic",
    url: "https://nitefold.org/sounds/highway-traffic.mp3",
  },
  { id: 40, name: "Train", url: "https://nitefold.org/sounds/train.mp3" },
  {
    id: 41,
    name: "Train Onboard",
    url: "https://nitefold.org/sounds/train-onboard.mp3",
  },
  { id: 42, name: "Airport", url: "https://nitefold.org/sounds/airport.mp3" },
  {
    id: 43,
    name: "Airplane Cabin",
    url: "https://nitefold.org/sounds/airplane-cabin.mp3",
  },
  { id: 44, name: "Office", url: "https://nitefold.org/sounds/office.mp3" },
  {
    id: 45,
    name: "Dishwasher",
    url: "https://nitefold.org/sounds/dishwasher.mp3",
  },
  {
    id: 46,
    name: "Hair Dryer",
    url: "https://nitefold.org/sounds/hair-dryer.mp3",
  },
  {
    id: 47,
    name: "Gas Stove",
    url: "https://nitefold.org/sounds/gas-stove.mp3",
  },
  {
    id: 48,
    name: "Robot Drill",
    url: "https://nitefold.org/sounds/robot-drill.mp3",
  },
  {
    id: 49,
    name: "Metal Stairs",
    url: "https://nitefold.org/sounds/stairs-metal.mp3",
  },
  { id: 50, name: "Crickets", url: "https://nitefold.org/sounds/crickets.mp3" },
  {
    id: 51,
    name: "Frogs at Night",
    url: "https://nitefold.org/sounds/frogs-night.mp3",
  },
  {
    id: 52,
    name: "Heartbeat",
    url: "https://nitefold.org/sounds/heartbeat.mp3",
  },
  {
    id: 53,
    name: "Clock Ticking",
    url: "https://nitefold.org/sounds/clock-ticking.mp3",
  },
  {
    id: 54,
    name: "Music Box",
    url: "https://nitefold.org/sounds/music-box.mp3",
  },
  {
    id: 55,
    name: "Violin Calm",
    url: "https://nitefold.org/sounds/violin-calm.mp3",
  },
];

let tested = 0;
let working = 0;
let broken = [];

console.log("Testing audio URLs...\n");

function testUrl(sound) {
  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      broken.push(`${sound.id}: ${sound.name} (TIMEOUT)`);
      resolve();
    }, 5000);

    try {
      const request = https.request(
        new URL(sound.url),
        {
          method: "HEAD",
        },
        (res) => {
          clearTimeout(timeout);
          tested++;
          if ([200, 206, 301, 302].includes(res.statusCode)) {
            working++;
            console.log(`✅ ${sound.id}: ${sound.name} (${res.statusCode})`);
          } else {
            broken.push(`${sound.id}: ${sound.name} (${res.statusCode})`);
            console.log(`❌ ${sound.id}: ${sound.name} (${res.statusCode})`);
          }
          resolve();
        }
      );

      request.on("error", (err) => {
        clearTimeout(timeout);
        broken.push(`${sound.id}: ${sound.name} (ERROR: ${err.message})`);
        console.log(`❌ ${sound.id}: ${sound.name} (ERROR)`);
        resolve();
      });

      request.end();
    } catch (err) {
      clearTimeout(timeout);
      broken.push(`${sound.id}: ${sound.name} (PARSE ERROR: ${err.message})`);
      console.log(`❌ ${sound.id}: ${sound.name} (PARSE ERROR)`);
      resolve();
    }
  });
}

async function runTests() {
  for (const sound of soundsToTest) {
    await testUrl(sound);
    // Add small delay to avoid rate limiting
    await new Promise((resolve) => setTimeout(resolve, 150));
  }

  console.log("\n" + "=".repeat(50));
  console.log(`\nResults: ${working}/${tested} working`);

  if (broken.length > 0) {
    console.log(`\nBroken URLs (${broken.length}):`);
    broken.forEach((url) => console.log(`  ${url}`));
  } else {
    console.log("\n✅ All URLs are working!");
  }
}

runTests();
