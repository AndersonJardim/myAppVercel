"use client"

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Menu, Twitter, Linkedin, Youtube } from "lucide-react";
import { Button } from "@/components/ui/button";

// Importações para Face API
import * as faceapi from 'face-api.js';

// Importações para Firebase
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, addDoc, onSnapshot, query, orderBy, serverTimestamp } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "YOUR_ACTUAL_API_KEY",
  authDomain: "YOUR_ACTUAL_AUTH_DOMAIN",
  projectId: "YOUR_ACTUAL_PROJECT_ID",
  storageBucket: "YOUR_ACTUAL_STORAGE_BUCKET",
  messagingSenderId: "YOUR_ACTUAL_MESSAGING_SENDER_ID",
  appId: "YOUR_ACTUAL_APP_ID"
};

// Inicialize o Firebase fora do componente para evitar reinicializações
let app;
let db;
// Verifica se o Firebase já foi inicializado para evitar erros de "already initialized"
if (!initializeApp._delegate?.options) { // Checagem simples, pode ser mais robusta se necessário
  app = initializeApp(firebaseConfig);
} else {
  app = initializeApp._delegate; // Usa a instância existente
}
db = getFirestore(app);


export default function FaceDetectionDashboard() {
  // Referências para o elemento de vídeo e o canvas
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  //PERGUNTAS e RESPOSTA
  const [technicalAnswers, setTechnicalAnswers] = useState<string>(`
    1. Que regra utilizou para calcular a distância aproximada do rosto até a câmera?
       RESPOSTA: Ex: Utilizei a largura do bounding box do rosto. A distância é inversamente proporcional à largura do rosto na tela, calibrando com um valor de referência.

    2. Qual o trigger ou regra adotada para executar um registro detecções no Firebase?
       RESPOSTA: Ex: Um registro é salvo no Firebase quando um novo rosto é detectado ou quando um rosto já conhecido reaparece após um intervalo de 10 segundos, para evitar contagens excessivas.

    3. Explique claramente qual o critério adotado para evitar contagens repetidas?
       RESPOSTA: Para evitar contagens repetidas, utilizei os 'faceDescriptors' do face-api.js. 
       Mantenho uma lista de rostos recentemente detectados com seus descritores e timestamp. Ao detectar um novo rosto, comparo seu descritor com os da lista usando 'euclideanDistance'. Se a distância for menor que um limiar (ex: 0.6), considero o mesmo rosto. Contabilizo novamente apenas se um certo tempo (ex: 10 segundos) se passou desde a última contagem daquele rosto. Rostos que não são vistos por muito tempo são removidos da lista.
  `);

  // Estados para seus indicadores
  const [totalDetections, setTotalDetections] = useState(0);
  const [facesPerHour, setFacesPerHour] = useState("0"); // Exemplo
  const [latestDetections, setLatestDetections] = useState<any[]>([]); // Para exibir as últimas detecções


  // Este useEffect lida com a inicialização da câmera e a detecção de rostos
  useEffect(() => {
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
        let displaySize = { width: video.videoWidth, height: video.videoHeight }; // Inicializa com as dimensões intrínsecas do vídeo

        // Ajustar as dimensões do canvas e iniciar o loop de detecção quando o vídeo começar a tocar
        video.addEventListener('play', () => {
          // Atualiza displaySize com as dimensões renderizadas do vídeo
          displaySize = { width: video.clientWidth, height: video.clientHeight };
          faceapi.matchDimensions(canvas, displaySize);

          const MIN_TIME_BETWEEN_SAME_FACE_DETECTIONS = 10 * 1000; // 10 segundos
          const KNOWN_FACES_CLEANUP_INTERVAL = 60 * 1000; // 1 minuto para limpar rostos antigos
          const knownFaces: { descriptor: Float32Array, lastSeen: number }[] = [];
          const THRESHOLD_DISTANCE = 0.6; // Limiar para comparar faceDescriptors

          const detectionInterval = setInterval(async () => {
            if (video.paused || video.ended || !video.srcObject) { // Adiciona checagem para srcObject
                console.log("Vídeo parado ou stream não disponível, pulando detecção.");
                return;
            }
            if (displaySize.width === 0 || displaySize.height === 0) {
                console.log("Dimensões do vídeo ainda não disponíveis, aguardando...");
                // Tenta re-obter as dimensões caso ainda não estejam setadas corretamente
                displaySize = { width: video.clientWidth, height: video.clientHeight };
                if(displaySize.width > 0 && displaySize.height > 0) {
                    faceapi.matchDimensions(canvas, displaySize);
                } else {
                    return; // Pula esta iteração se as dimensões ainda são 0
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
                const expressions = Object.keys(detection.expressions).reduce((a, b) => detection.expressions[a] > detection.expressions[b] ? a : b);
                ctx.fillText(`Humor: ${expressions}`, x + width + 5, y + 80);
              }

              let isNewFace = true;
              let foundKnownFaceIndex = -1;

              for (let i = 0; i < knownFaces.length; i++) {
                const knownFace = knownFaces[i];
                if (detection.descriptor) {
                  const distance = faceapi.euclideanDistance(knownFace.descriptor, detection.descriptor);
                  if (distance < THRESHOLD_DISTANCE) {
                    isNewFace = false;
                    foundKnownFaceIndex = i;
                    break;
                  }
                }
              }

              const currentTime = Date.now();

              if (isNewFace && detection.descriptor) { // Adiciona verificação de detection.descriptor aqui também
                knownFaces.push({ descriptor: detection.descriptor, lastSeen: currentTime });
                console.log("Novo rosto detectado e salvo no Firebase.");
                addDoc(collection(db, "detections"), {
                  timestamp: serverTimestamp(),
                  distance: approximateDistance,
                  gender: detection.gender,
                  age: detection.age,
                  expressions: detection.expressions,
                }).catch(error => console.error("Erro ao salvar nova detecção no Firebase:", error));
              } else if (foundKnownFaceIndex !== -1) { // Modificado para checar foundKnownFaceIndex
                const lastSeenTime = knownFaces[foundKnownFaceIndex].lastSeen;
                if (currentTime - lastSeenTime > MIN_TIME_BETWEEN_SAME_FACE_DETECTIONS) {
                  knownFaces[foundKnownFaceIndex].lastSeen = currentTime;
                  console.log("Rosto conhecido re-detectado e salvo no Firebase.");
                  addDoc(collection(db, "detections"), {
                    timestamp: serverTimestamp(),
                    distance: approximateDistance,
                    gender: detection.gender,
                    age: detection.age,
                    expressions: detection.expressions,
                  }).catch(error => console.error("Erro ao salvar re-detecção no Firebase:", error));
                }
              }
            });

            // Limpeza de rostos antigos da lista 'knownFaces'
            for (let i = knownFaces.length - 1; i >= 0; i--) { // Itera de trás para frente para evitar problemas com splice
                if (currentTime - knownFaces[i].lastSeen > KNOWN_FACES_CLEANUP_INTERVAL) {
                    knownFaces.splice(i, 1);
                    console.log("Rosto antigo removido da lista de conhecidos.");
                }
            }

          }, 200); // Aumentei um pouco o intervalo para dar mais tempo para o processamento
          return () => clearInterval(detectionInterval); // Limpa o intervalo quando o componente desmonta ou 'play' é re-chamado
        });
      }
    }

    setupFaceDetection();

    return () => {
      if (videoRef.current && videoRef.current.srcObject) {
        (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
        videoRef.current.srcObject = null; // Libera o objeto stream
        console.log("Câmera e detecção paradas.");
      }
    };
  }, []);


  // Este useEffect lida com a escuta em tempo real do Firebase Firestore
  useEffect(() => {
    // Verifica se o db está inicializado (caso a config do firebase não esteja preenchida ainda)
    if (!db || !firebaseConfig.apiKey || firebaseConfig.apiKey === "YOUR_ACTUAL_API_KEY") {
        console.warn("Configuração do Firebase não preenchida. O listener do Firestore não será iniciado.");
        if(firebaseConfig.apiKey === "YOUR_ACTUAL_API_KEY"){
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
          timestamp: data.timestamp ? new Date(data.timestamp.toDate()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'N/A'
        });
      });

      console.log("Dados do Firebase atualizados:", fetchedDetections);

      setTotalDetections(fetchedDetections.length);
      setLatestDetections(fetchedDetections.slice(0, 5));

      // Lógica para Faces por Hora (simplificada)
      if (fetchedDetections.length > 0) {
        const now = Date.now();
        const oneHourAgo = now - (60 * 60 * 1000);
        // Filtra as detecções da última hora
        // Certifique-se que data.timestamp.toDate().getTime() é usado para comparação correta
        const detectionsLastHour = fetchedDetections.filter(d => {
            const detectionTimestamp = doc.data().timestamp; // Precisa pegar o timestamp original do Firebase
            return detectionTimestamp && detectionTimestamp.toDate().getTime() > oneHourAgo;
        }).length;
        setFacesPerHour(detectionsLastHour.toString()); // Atualiza com o número de detecções na última hora
      } else {
        setFacesPerHour("0");
      }

    }, (error) => {
      console.error("Erro ao ouvir o Firebase Firestore:", error);
      alert(`Erro ao conectar com o Firebase Firestore: ${error.message}. Verifique suas credenciais e regras de segurança do Firestore.`);
    });

    return () => unsubscribe();
  }, []); // Adicione 'db' ao array de dependências se ele puder mudar, mas com a inicialização global, não deve ser necessário.

  return (
    <div className="min-h-screen bg-black text-white p-6">
      {/* ATUALIZAÇÃO AQUI: Invertendo a ordem das colunas e suas larguras */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-8">

        {/* ATUALIZAÇÃO: Conteúdo da Câmera agora vem PRIMEIRO no código para aparecer à esquerda */}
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

        {/* ATUALIZAÇÃO: "Dashboard Info" (Indicadores, etc.) agora vem DEPOIS no código para aparecer à direita */}
        <div className="space-y-8">
          {/* Header da Dashboard */}
          <div className="flex items-center gap-4">
            <Image src="/face-scan-square.svg" alt="Dashboard Icon" width={60} height={60} className="rounded-full" /> {/* Substitua por um logo real */}
            <div>
              <h1 className="text-2xl font-mono">FACE FLOW DASHBOARD</h1>
              <p className="text-gray-400">MONITORAMENTO DE FLUXO DE PESSOAS</p>
            </div>
          </div>

          {/* Área de Indicadores Analíticos */}
          <div className="space-y-6">
            <h2 className="text-xl font-mono text-gray-200">Indicadores Analíticos</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-gray-900 rounded-lg p-4">
                <p className="text-gray-400 text-sm">Total de Detecções</p>
                <h3 className="text-3xl font-bold">{totalDetections}</h3>
              </div>
              <div className="bg-gray-900 rounded-lg p-4">
                <p className="text-gray-400 text-sm">Rostos na Última Hora</p>
                <h3 className="text-3xl font-bold">{facesPerHour}</h3>
              </div>
            </div>

            {/* Últimas Detecções */}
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

          {/* Campo para Respostas Técnicas */}
          <section className="bg-gray-900 rounded-xl p-6">
            <h2 className="text-2xl font-mono mb-4">Respostas Técnicas</h2>
            <div className="bg-gray-800 p-4 rounded-md min-h-[250px] text-gray-300 whitespace-pre-wrap overflow-y-auto">
              {technicalAnswers}
            </div>
          </section>

          {/* Social Links e Copyright */}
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
              <p>© 2025 - Anderson Jardim - Face Flow Dashboard</p>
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