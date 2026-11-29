import type { FcSettings, FlightController, Plant, RcFrame, SimWorkerRequest, SimWorkerResponse } from '../contracts';
import { createFlightController } from '../fc';
import { createPlant } from '../physics';

const neutral: RcFrame = {
  roll: 0, pitch: 0, yaw: 0, throttle: 0, channels: [], signalPresent: false, arm: false, safetyOff: false,
};

interface Session {
  readonly plant: Plant;
  readonly controller: FlightController;
  settings: FcSettings;
  rc: RcFrame;
}

let session: Session | undefined;

self.addEventListener('message', ({ data }: MessageEvent<SimWorkerRequest>) => {
  try {
    const response = dispatch(data);
    if (response) self.postMessage(response);
  } catch (error) {
    session = undefined;
    self.postMessage({ type: 'error', message: error instanceof Error ? error.message : 'Simulator failed.' } satisfies SimWorkerResponse);
  }
});

function dispatch(request: SimWorkerRequest): SimWorkerResponse | undefined {
  if (request.type === 'init') {
    session = {
      plant: createPlant(request.config, request.options),
      controller: createFlightController(request.config.buildId, request.options.fixedStepS),
      settings: request.settings,
      rc: neutral,
    };
    return { type: 'ready' };
  }
  if (request.type === 'dispose') {
    session = undefined;
    return;
  }
  if (!session) throw new Error('Initialize the simulator before sending flight commands.');
  if (request.type === 'input') {
    session.rc = request.rc;
    return;
  }
  if (request.type === 'settings') {
    session.settings = request.settings;
    return;
  }
  if (!Number.isSafeInteger(request.steps) || request.steps < 1) throw new Error('Simulator advance requires a positive step count.');

  const { controller, plant, settings, rc } = session;
  let output = controller.step(plant.readSensors(), settings);
  plant.step({ actuators: output.actuators, rc });
  for (let step = 1; step < request.steps; step++) {
    output = controller.step(plant.readSensors(), settings);
    plant.step({ actuators: output.actuators, rc });
  }
  return { type: 'snapshot', snapshot: { state: plant.readState(), sensors: plant.readSensors(), controller: output } };
}
