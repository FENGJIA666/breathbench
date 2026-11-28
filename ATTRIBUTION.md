# Data credits

BreathBench contains information from the **BIDMC PPG and Respiration Dataset v1.0.0**, released by Marco Pimentel, Alistair Johnson, Peter Charlton and David Clifton on PhysioNet in 2018. The dataset and the derived data in `data/resp.json` are available under the Open Data Commons Attribution License v1.0. [Dataset](https://physionet.org/content/bidmc/1.0.0/) · [Dataset DOI](https://doi.org/10.13026/C2208R) · [License](https://opendatacommons.org/licenses/by/1-0/)

## How the data changed

The BIDMC authors selected eight-minute segments from 53 intensive-care stays in the MIMIC II Waveform Database Matched Subset. Two annotators independently marked breaths on the impedance respiration trace. The authors distributed the waveforms and annotations in WFDB, CSV and MATLAB formats. [Upstream modification notice](https://physionet.org/files/bidmc/1.0.0/LICENSE) · [Original waveform collection](https://archive.physionet.org/physiobank/database/mimic2wdb/matched/)

`data/resp.json` is a modified extract of the BIDMC signal and breath CSV files. BreathBench averages groups of ten samples from the 125 Hz `RESP` channel, giving 12.5 samples per second. It scales and rounds these averages to integers for storage. It keeps each reader’s marks separately, offsets sample positions to start at zero, and clips to the eight-minute interval. Within each reader it sorts timestamps and counts repeated identical timestamps once. Estimates, window counts and error summaries are calculated by BreathBench. [Preparation script](scripts/prepare.py) · [PhysioNet’s modified-file terms](https://archive.physionet.org/copying.shtml#data)

## References

- Pimentel MAF et al. *Toward a Robust Estimation of Respiratory Rate From Pulse Oximeters*. IEEE Transactions on Biomedical Engineering, 64(8), 1914–1923 (2017, first published online in 2016). This paper introduced the BIDMC dataset. [Article](https://doi.org/10.1109/TBME.2016.2613124)
- Saeed M et al. *Multiparameter intelligent monitoring in intensive care II (MIMIC-II)*. Critical Care Medicine, 39(5), 952–960 (2011). [Article](https://doi.org/10.1097/CCM.0b013e31820a92c6)
- Goldberger AL et al. *PhysioBank, PhysioToolkit, and PhysioNet*. Circulation, 101(23), e215–e220 (2000). [Article](https://doi.org/10.1161/01.CIR.101.23.e215)
- Pollard T et al. *PhysioNet as a global platform for biomedical research*. Nature Health, 1, 792–795 (2026). [Article](https://doi.org/10.1038/s44360-026-00096-z)
