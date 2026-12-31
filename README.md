# Vokabel-App

Web-Apps zum Lernen von Vokabeln und Texten. Die Startseite ist die Sprachauswahl, die Apps liegen in `franzoesisch/` und `englisch/` und nutzen `modell/` gemeinsam. Die Kapitel liegen hier nur verschlüsselt.

## Fremde Bestandteile

- `modell/`: Spracherkennung [STT European FastConformer Hybrid Large P&C](https://catalog.ngc.nvidia.com/orgs/nvidia/teams/nemo/models/stt_multilingual_fastconformer_hybrid_large_pc_blend_eu) von NVIDIA, als int8-ONNX aus [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx), hier nur verschlüsselt und in Teile zerlegt, für den privaten Gebrauch.
- `franzoesisch/schrift/`: Handschrifterkennung [PyLaia RIMES](https://huggingface.co/Teklia/pylaia-rimes) von Teklia, MIT-Lizenz, hier nach ONNX umgewandelt.
- `franzoesisch/ort/`, `englisch/ort/`: [ONNX Runtime Web](https://github.com/microsoft/onnxruntime), MIT-Lizenz.
- `englisch/schrift/`: Handschrifterkennung [PyLaia IAM](https://huggingface.co/Teklia/pylaia-iam) von Teklia, MIT-Lizenz, hier nach ONNX umgewandelt.
