"use client"

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Menu, Twitter, Linkedin, Youtube } from "lucide-react";
import { Button } from "@/components/ui/button";

// Importações para Face API
import * as faceapi from 'face-api.js';

// Importações para Firebase
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore, collection, addDoc, onSnapshot, query, orderBy, serverTimestamp } from 'firebase/firestore';

// --- ATENÇÃO: SUBSTITUA COM SUAS CREDENCIAIS REAIS DO FIREBASE! ---
// Certifique-se de que esses valores NÃO são os placeholders "YOUR_ACTUAL_API_KEY" etc.
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "YOUR_ACTUAL_API_KEY", // Melhor prática para variáveis de ambiente
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "YOUR_ACTUAL_AUTH_DOMAIN",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "YOUR_ACTUAL_PROJECT_ID",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "YOUR_ACTUAL_STORAGE_BUCKET",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "YOUR_ACTUAL_MESSAGING_SENDER_ID",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "YOUR_ACTUAL_APP_ID"
};

// Inicialize o Firebase fora do componente para evitar reinicializações
let appInstance;
if (!getApps().length) {
  appInstance = initializeApp(firebaseConfig);
} else {
  appInstance = getApp();
}
const db = getFirestore(appInstance);


export default function FaceDetectionDashboard() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [totalDetections, setTotalDetections] = useState(0);
  const [facesLastHour, setFacesLastHour] = useState("0");
  const [latestDetections, setLatestDetections] = useState<any[]>([]);

  const [technicalAnswers, setTechnicalAnswers] = useState<string>(`
    1. Que regra utilizou para calcular a distância aproximada do rosto até a câmera?
       RESPOSTA: Para estimar a distância, utilizei uma relação inversa entre a largura do bounding box do rosto detectado e uma largura de referência conhecida. A fórmula aplicada é: Distância Aproximada (metros) = (Largura_Rosto_Referencia_1m / Largura_BoundingBox_Pixels) * 1. O valor de 'Largura_Rosto_Referencia_1m' é um parâmetro empírico que deve ser calibrado para o ambiente específico e a câmera utilizada. Quanto maior a largura do rosto na tela (em pixels), mais próximo ele está.

    2. Qual o trigger ou regra adotada para executar um registro detecções no Firebase?
       RESPOSTA: Adotei um trigger baseado na identificação e na temporalidade de cada rosto. Um registro é salvo no Firebase sob duas condições principais:
       a) **Novo Rosto:** Se um rosto detectado não possui similaridade com nenhum rosto já registrado na lista de 'rostos conhecidos' (baseado nos descritores faciais e um limiar de distância euclidiana), ele é considerado um "novo rosto" e sua detecção é imediatamente salva.
       b) **Reaparecimento do Rosto:** Se um rosto já conhecido é detectado novamente, um registro é salvo apenas se um período mínimo de 'MIN_TIME_BETWEEN_SAME_FACE_DETECTIONS' (atualmente 10 segundos) tiver se passado desde sua última detecção registrada. Isso evita a contagem excessiva do mesmo indivíduo em um fluxo contínuo.

    3. Explique claramente qual o critério adotado para evitar contagens repetidas?
       RESPOSTA: O critério central para evitar contagens repetidas é o uso dos 'faceDescriptors' fornecidos pela biblioteca 'face-api.js', em conjunto com uma gestão de "rostos conhecidos" em memória.
       - **Identificação:** Ao detectar um rosto, seu 'faceDescriptor' (um vetor numérico que representa as características únicas do rosto) é comparado com os descritores de uma lista interna de 'knownFaces'. A comparação é feita utilizando a 'distância euclidiana'. Se a distância entre o descritor do rosto atual e um descritor na lista for menor que um 'THRESHOLD_DISTANCE' (definido como 0.6), o rosto é considerado o mesmo.
       - **Temporalidade:** Cada rosto na lista 'knownFaces' armazena o 'lastSeen' (timestamp da última vez que foi visto/contabilizado). Um rosto conhecido só é contabilizado novamente (e salvo no Firebase) se o tempo atual for maior que 'lastSeen' + 'MIN_TIME_BETWEEN_SAME_FACE_DETECTIONS' (10 segundos). Isso impede múltiplos registros de uma pessoa que permanece na frente da câmera por alguns segundos.
       - **Limpeza:** A lista 'knownFaces' é periodicamente limpa. Rostos que não são vistos por um período maior que 'KNOWN_FACES_CLEANUP_INTERVAL' (1 minuto) são removidos para gerenciar a memória e evitar que a lista cresça indefinidamente com rostos que já saíram do ambiente.
       Esta abordagem balanceia a detecção de novos indivíduos com a prevenção de contagens inflacionadas por indivíduos que permanecem ou transitam rapidamente na área de monitoramento.
  `);

  // Este useEffect lida com a inicialização da câmera e a detecção de rostos
  useEffect(() => {
    // ATENÇÃO: Verificação adicionada para garantir que o código só rode no browser
    if (typeof window === 'undefined') return;

    async function setupFaceDetection() {
      // 1. Carregar Modelos do Face API
      try {
        await faceapi.nets.tinyFaceDetector.loadFromUri('/models');
        await faceapi.nets.faceLandmark68Net.loadFromUri('/models');
        await faceapi.nets.faceRecognitionNet.loadFromUri('/models');
        await faceapi.nets.faceExpressionNet.loadFromUri('/models');
        await faceapi.nets.ageGenderNet.loadFromUri('/models');
        console.log("Modelos do Face API carregados com sucesso.");
      } catch (error) {
        console.error("Erro ao carregar modelos do Face API:", error);
        alert("Erro ao carregar modelos de reconhecimento facial. Verifique a pasta 'public/models' e o console para mais detalhes.");
        return;
      }

      // 2. Acessar a Webcam
      if (videoRef.current) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: {} });
          videoRef.current.srcObject = stream;
          videoRef.current.onloadedmetadata = () => {
            videoRef.current?.play();
          };
          console.log("Câmera acessada com sucesso.");
        } catch (err) {
          console.error("Erro ao acessar a câmera:", err);
          alert("Por favor, permita o acesso à sua webcam para continuar.");
          return;
        }
      }

      // 3. Iniciar a detecção após o vídeo carregar
      if (videoRef.current && canvasRef.current) {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        let displaySize = { width: video.videoWidth, height: video.videoHeight };

        video.addEventListener('play', () => {
          displaySize = { width: video.clientWidth, height: video.clientHeight };
          faceapi.matchDimensions(canvas, displaySize);

          const MIN_TIME_BETWEEN_SAME_FACE_DETECTIONS = 10 * 1000; // 10 segundos
          const KNOWN_FACES_CLEANUP_INTERVAL = 60 * 1000; // 1 minuto para limpar rostos antigos
          const knownFaces: { descriptor: Float32Array, lastSeen: number }[] = [];
          const THRESHOLD_DISTANCE = 0.6; // Limiar para comparar faceDescriptors

          const detectionInterval = setInterval(async () => {
            if (video.paused || video.ended || !video.srcObject) {
              console.log("Vídeo parado ou stream não disponível, pulando detecção.");
              return;
            }
            if (displaySize.width === 0 || displaySize.height === 0) {
              displaySize = { width: video.clientWidth, height: video.clientHeight };
              if(displaySize.width > 0 && displaySize.height > 0) {
                faceapi.matchDimensions(canvas, displaySize);
              } else {
                return;
              }
            }

            const detections = await faceapi.detectAllFaces(video, new faceapi.TinyFaceDetectorOptions())
              .withFaceLandmarks()
              .withFaceExpressions()
              .withAgeAndGender()
              .withFaceDescriptors();

            const resizedDetections = faceapi.resizeResults(detections, displaySize);

            canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);

            faceapi.draw.drawDetections(canvas, resizedDetections);

            const currentTime = Date.now(); // Pega o tempo atual uma vez por iteração

            resizedDetections.forEach(detection => {
              const box = detection.detection.box;
              const { x, y, width, height } = box;

              const REFERENCE_FACE_WIDTH_AT_1_METER = 100;
              let approximateDistance = (REFERENCE_FACE_WIDTH_AT_1_METER / width) * 1;

              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.fillStyle = 'white';
                ctx.font = '16px Arial';
                ctx.fillText(`Dist: ${approximateDistance.toFixed(2)}m`, x + width + 5, y + 20);
                ctx.fillText(`Idade: ${Math.round(detection.age)}`, x + width + 5, y + 40);
                ctx.fillText(`Gênero: ${detection.gender === 'male' ? 'M' : 'F'}`, x + width + 5, y + 60);
                const expressions = Object.keys(detection.expressions).reduce((a, b) => detection.expressions[a] > detection.expressions[b] ? a : b, 'neutro');
                ctx.fillText(`Humor: ${expressions}`, x + width + 5, y + 80);
              }

              // ATENÇÃO: A lógica para salvar no Firebase e o bônus de contagem repetida estão aqui
              let isNewFace = true;
              let foundKnownFaceIndex = -1;

              if (!detection.descriptor) {
                console.warn("Descritor facial não disponível para detecção, pulando rastreamento de rosto.");
                return;
              }

              for (let i = 0; i < knownFaces.length; i++) {
                const knownFace = knownFaces[i];
                const distance = faceapi.euclideanDistance(knownFace.descriptor, detection.descriptor);
                if (distance < THRESHOLD_DISTANCE) {
                  isNewFace = false;
                  foundKnownFaceIndex = i;
                  break;
                }
              }

              if (isNewFace) {
                knownFaces.push({ descriptor: detection.descriptor, lastSeen: currentTime });
                console.log("Novo rosto detectado. Tentando salvar no Firebase...");
                addDoc(collection(db, "detections"), {
                  timestamp: serverTimestamp(),
                  distance: approximateDistance,
                  gender: detection.gender,
                  age: detection.age,
                  expressions: detection.expressions,
                }).then(() => {
                  console.log("Detecção salva com sucesso no Firebase.");
                }).catch(error => {
                  console.error("Erro ao salvar nova detecção no Firebase:", error);
                  // ATENÇÃO: Verifique o console do navegador e os logs do Firebase para erros aqui!
                });
              } else if (foundKnownFaceIndex !== -1) {
                const lastSeenTime = knownFaces[foundKnownFaceIndex].lastSeen;
                if (currentTime - lastSeenTime > MIN_TIME_BETWEEN_SAME_FACE_DETECTIONS) {
                  knownFaces[foundKnownFaceIndex].lastSeen = currentTime;
                  console.log("Rosto conhecido re-detectado. Tentando salvar no Firebase...");
                  addDoc(collection(db, "detections"), {
                    timestamp: serverTimestamp(),
                    distance: approximateDistance,
                    gender: detection.gender,
                    age: detection.age,
                    expressions: detection.expressions,
                  }).then(() => {
                    console.log("Re-detecção salva com sucesso no Firebase.");
                  }).catch(error => {
                    console.error("Erro ao salvar re-detecção no Firebase:", error);
                    // ATENÇÃO: Verifique o console do navegador e os logs do Firebase para erros aqui!
                  });
                }
              }
            });

            // Limpeza de rostos antigos da lista 'knownFaces'
            for (let i = knownFaces.length - 1; i >= 0; i--) {
                if (currentTime - knownFaces[i].lastSeen > KNOWN_FACES_CLEANUP_INTERVAL) {
                    knownFaces.splice(i, 1);
                    console.log("Rosto antigo removido da lista de conhecidos.");
                }
            }

          }, 200);

          return () => clearInterval(detectionInterval);
        });
      }
    }

    setupFaceDetection();

    return () => {
      if (videoRef.current && videoRef.current.srcObject) {
        (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
        videoRef.current.srcObject = null;
        console.log("Câmera e detecção paradas.");
      }
    };
  }, []);


  // Este useEffect lida com a escuta em tempo real do Firebase Firestore
  useEffect(() => {
    // ATENÇÃO: Verificação de credenciais e db
    // Se as credenciais ainda são placeholders, não tente iniciar o listener
    const isFirebaseConfigured = firebaseConfig.apiKey !== "YOUR_ACTUAL_API_KEY" && !!firebaseConfig.apiKey;

    if (!db || !isFirebaseConfigured) {
        console.warn("Configuração do Firebase não preenchida. O listener do Firestore não será iniciado.");
        if(!isFirebaseConfigured){
            alert("ATENÇÃO: Configure suas credenciais do Firebase em page.tsx para que o contador e o salvamento de dados funcionem!");
        }
        return;
    }

    console.log("Configurando listener do Firebase...");
    const q = query(collection(db, "detections"), orderBy("timestamp", "desc"));

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const fetchedDetections: any[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        fetchedDetections.push({
          id: doc.id,
          ...data,
          // CORREÇÃO: Passar o objeto Timestamp diretamente para o Date, depois formatar
          timestamp: data.timestamp ? new Date(data.timestamp.toDate()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'N/A'
        });
      });

      console.log("Dados do Firebase atualizados:", fetchedDetections);

      // Atualiza o total de detecções
      setTotalDetections(fetchedDetections.length);
      setLatestDetections(fetchedDetections.slice(0, 5));

      // Lógica para "Rostos na Última Hora"
      if (fetchedDetections.length > 0) {
        const now = Date.now();
        const oneHourAgo = now - (60 * 60 * 1000);

        const detectionsInLastHour = fetchedDetections.filter(d => {
            // CORREÇÃO: Acessar o timestamp original do documento antes de toDate()
            // e garantir que é um objeto Timestamp do Firebase
            const firestoreTimestamp = doc.data().timestamp; // Pega o timestamp do doc atual
            if (firestoreTimestamp && typeof firestoreTimestamp.toDate === 'function') {
                return firestoreTimestamp.toDate().getTime() > oneHourAgo;
            }
            return false;
        }).length;
        setFacesLastHour(detectionsInLastHour.toString());
      } else {
        setFacesLastHour("0");
      }

    }, (error) => {
      console.error("Erro ao ouvir o Firebase Firestore:", error);
      alert(`Erro ao conectar com o Firebase Firestore: ${error.message}. Verifique suas credenciais e regras de segurança do Firestore.`);
    });

    return () => unsubscribe();
  }, [db]); // CORREÇÃO: Adicione 'db' como dependência para garantir que o listener seja reconfigurado se 'db' mudar (embora improvável com a inicialização global)


  return (
    <div className="min-h-screen bg-black text-white p-6">
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-8">

        {/* Câmera e Detecções em Tempo Real */}
        <div className="space-y-8">
          <h2 className="text-2xl font-mono">Câmera e Detecções em Tempo Real</h2>
          <div className="relative w-full aspect-video bg-gray-900 rounded-lg flex items-center justify-center overflow-hidden">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              width="100%"
              height="100%"
              style={{ objectFit: "contain", transform: "scaleX(-1)" }}
              className="absolute inset-0 z-10 rounded-lg"
            />
            <canvas
              ref={canvasRef}
              className="absolute inset-0 z-20 rounded-lg"
            />
            {!videoRef.current?.srcObject && (
              <p className="text-gray-500 z-0">Aguardando acesso à webcam...</p>
            )}
          </div>

          <section className="bg-gray-900 rounded-xl p-6">
            <h2 className="text-2xl font-mono mb-4">Gráficos de Fluxo (Placeholder)</h2>
            <div className="h-64 flex items-center justify-center text-gray-500">
              <span>Gráfico de fluxo de pessoas (ex: por hora do dia) - Implementação futura.</span>
            </div>
          </section>
        </div>

        {/* Dashboard Info (Indicadores, Respostas Técnicas) */}
        <div className="space-y-8">
          <div className="flex items-center gap-4">
            <Image src="/face-scan-square.svg" alt="Dashboard Icon" width={60} height={60} className="rounded-full" />
            <div>
              <h1 className="text-2xl font-mono">FACE FLOW DASHBOARD</h1>
              <p className="text-gray-400">MONITORAMENTO DE FLUXO DE PESSOAS</p>
            </div>
          </div>

          <div className="space-y-6">
            <h2 className="text-xl font-mono text-gray-200">Indicadores Analíticos</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-gray-900 rounded-lg p-4">
                <p className="text-gray-400 text-sm">Total de Detecções</p>
                <h3 className="text-3xl font-bold">{totalDetections}</h3>
              </div>
              <div className="bg-gray-900 rounded-lg p-4">
                <p className="text-gray-400 text-sm">Rostos na Última Hora</p>
                <h3 className="text-3xl font-bold">{facesLastHour}</h3>
              </div>
            </div>

            <div className="bg-gray-900 rounded-lg p-4">
              <h3 className="text-xl font-mono mb-2">Últimas Detecções</h3>
              <ul className="text-gray-400 text-sm space-y-1 max-h-60 overflow-y-auto">
                {latestDetections.length > 0 ? (
                  latestDetections.map((detection) => (
                    <li key={detection.id} className="flex items-center justify-between">
                      <span>
                        {detection.timestamp} - Dist: {detection.distance?.toFixed(2)}m
                      </span>
                      <span className="ml-2 text-xs">
                        G: {detection.gender === 'male' ? 'M' : (detection.gender === 'female' ? 'F' : '?')} | I: {Math.round(detection.age || 0)} | H: {
                          detection.expressions && Object.keys(detection.expressions).length > 0
                            ? Object.keys(detection.expressions).reduce((a, b) => (detection.expressions[a] > detection.expressions[b] ? a : b), 'neutro')
                            : 'N/A'
                        }
                      </span>
                    </li>
                  ))
                ) : (
                  <li>Nenhuma detecção recente. Aguardando dados...</li>
                )}
              </ul>
            </div>
          </div>

          <section className="bg-gray-900 rounded-xl p-6">
            <h2 className="text-2xl font-mono mb-4">Respostas Técnicas</h2>
            <div className="bg-gray-800 p-4 rounded-md min-h-[250px] text-gray-300 whitespace-pre-wrap overflow-y-auto">
              {technicalAnswers}
            </div>
          </section>

          <div className="space-y-4 mt-auto">
            <div className="flex gap-4">
              <Button variant="ghost" size="icon" asChild>
                <Link href="#" legacyBehavior><a><Twitter className="w-5 h-5" /></a></Link>
              </Button>
              <Button variant="ghost" size="icon" asChild>
                <Link href="#" legacyBehavior><a><Linkedin className="w-5 h-5" /></a></Link>
              </Button>
              <Button variant="ghost" size="icon" asChild>
                <Link href="#" legacyBehavior><a><Youtube className="w-5 h-5" /></a></Link>
              </Button>
            </div>
            <div className="text-gray-400 text-sm">
              <p>© 2024 Face Flow Dashboard</p>
              <div className="flex gap-4">
                <Link href="#" className="hover:text-white">
                  Privacidade
                </Link>
                <Link href="#" className="hover:text-white">
                  Termos
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}