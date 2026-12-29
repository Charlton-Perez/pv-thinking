vortexTab({
  id: 'surface', title: 'Surface temperature anomaly', amp: 'ampS', range: [-15, 15],
  ampLabel: 'Surface potential temperature anomaly',
  heading: 'Why does warm surface air act like a positive PV anomaly?',
  intro: 'Here the PV of the air is left alone and only the potential temperature at the ground is changed. A warm patch still induces a cyclone, strongest at the surface and fading with height.',
  presets: [
    { label: 'Fig. 16a: warm, +10 K', fig: 'Fig. 16a', set: { ampS: 10 }, paper: [-31, 0.8, 16] },
    { label: 'Fig. 16b: cold, −10 K', fig: 'Fig. 16b', set: { ampS: -10 }, paper: [18, -0.5, 17] }],
  tasks: [
    'Compare Fig. 16a with the lowered tropopause on the first tab. At what height is the wind strongest in each?',
    'Halve the radius of the anomaly. How high does the circulation reach now?',
    'Make the troposphere less stable. Does the circulation get deeper or shallower?',
    'Change the stability of the stratosphere. Why does it matter so little here?'],
  method: [
    'The PV on each potential temperature surface is the same as in the undisturbed state. The tool changes only the potential temperature at the lower boundary, then finds the circular vortex in gradient-wind and hydrostatic balance that fits.',
    'The set-up follows Hoskins, McIntyre and Robertson (1985) and Thorpe (1985). The anomaly is specified against potential radius, as on the tropopause tab. The atmosphere is undisturbed at the edge of the domain, 5,000 km out, and pressure anomalies are relative to that edge.']
});
