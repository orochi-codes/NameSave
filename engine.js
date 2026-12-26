import * as tf from '@tensorflow/tfjs-core'
import '@tensorflow/tfjs-backend-cpu'
import * as mobilenet from '@tensorflow-models/mobilenet'
Object.assign(window,{tf,mobilenet})

import {setWasmPaths,setThreadsCount} from '@tensorflow/tfjs-backend-wasm'
setWasmPaths(chrome.runtime.getURL(''))
setThreadsCount(1)
tf.env().set('WASM_HAS_MULTITHREAD_SUPPORT',false)
