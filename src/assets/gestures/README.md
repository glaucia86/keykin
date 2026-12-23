# MediaPipe Gesture Recognizer

The unmodified [Google MediaPipe Gesture Recognizer model](https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task) is the float16 release 1. The [model card](https://huggingface.co/litert-community/MediaPipe-GestureRecognizer/tree/cdc67a52ca3c423d75bb32c5e636a94a2163cf73) lists the Apache 2.0 license. Its SHA-256 digest is `97952348cf6a6a4915c2ea1496b4b37ebabc50cbbf80571435643c455f2b0482`.

Keykin packages the classic worker build of [MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/1.5.0) from the locked npm dependency. The worker downloads the model and runtime from this site after opt-in. It disables the SDK's network logging. See [LICENSE](LICENSE) and the SDK's NOTICE included in the built site.
