"use client"

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Menu, Twitter, Linkedin, Youtube } from "lucide-react";
import { Button } from "@/components/ui/button";

import * as faceapi from 'face-api.js';
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, addDoc, onSnapshot, query, orderBy } from 'firebase/firestore';

export default function FaceDetectionDashboard() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [totalDetections, setTotalDetections] = useState(0);
  const [facesPerHour, setFacesPerHour] = useState("N/A"); // Exemplo
  const [latestDetections, setLatestDetections] = useState<any[]>([]);
  const [technicalAnswers, setTechnicalAnswers] = useState(""); // Para as respostas das perguntas

  // useEffect para carregar modelos do Face API e iniciar a câmera
  useEffect(() => {
    async function setupFaceDetection() {
      // 1. Carregar Modelos do Face API (descomente e implemente quando for integrar)
      // await faceapi.nets.tinyFaceDetector.loadFromUri('/models');
      // await faceapi.nets.faceLandmark68Net.loadFromUri('/models');
      // await faceapi.nets.faceRecognitionNet.loadFromUri('/models');
      // await faceapi.nets.faceExpressionNet.loadFromUri('/models');
      // await faceapi.nets.ageGenderNet.loadFromUri('/models');

      // 2. Acessar a Webcam
      if (videoRef.current) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: {} });
          videoRef.current.srcObject = stream;
          videoRef.current.onloadedmetadata = () => {
            videoRef.current?.play();
          };
        } catch (err) {
          console.error("Erro ao acessar a câmera:", err);
          alert("Por favor, permita o acesso à sua webcam para continuar.");
        }
      }

      // 3. Iniciar a detecção (descomente e implemente a lógica de detecção com canvas)
      // if (videoRef.current && canvasRef.current) {
      //   videoRef.current.addEventListener('play', () => {
      //     const video = videoRef.current!;
      //     const canvas = canvasRef.current!;
      //     const displaySize = { width: video.width, height: video.height };
      //     faceapi.matchDimensions(canvas, displaySize);

      //     setInterval(async () => {
      //       const detections = await faceapi.detectAllFaces(video, new faceapi.TinyFaceDetectorOptions())
      //         .withFaceLandmarks()
      //         .withFaceExpressions()
      //         .withAgeAndGender();

      //       const resizedDetections = faceapi.resizeResults(detections, displaySize);

      //       canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
      //       faceapi.draw.drawDetections(canvas, resizedDetections);
      //       // faceapi.draw.drawFaceLandmarks(canvas, resizedDetections);
      //       // faceapi.draw.drawFaceExpressions(canvas, resizedDetections);

      //       // Lógica para calcular distância, salvar no Firebase, e atualizar estados
      //       // Exemplo para atualizar o total de detecções (apenas um mock aqui)
      //       // setTotalDetections(prev => prev + resizedDetections.length);
      //       // setLatestDetections(resizedDetections.map(d => ({ timestamp: new Date().toLocaleTimeString(), gender: d.gender, age: Math.round(d.age) })));

      //     }, 100);
      //   });
      // }
    }

    setupFaceDetection();

    // Limpeza ao desmontar o componente
    return () => {
      if (videoRef.current && videoRef.current.srcObject) {
        (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      }
    };
  }, []); // O array vazio garante que o useEffect rode apenas uma vez ao montar

  // useEffect para configurar o Firebase Listener (descomente e implemente)
  // useEffect(() => {
  //   const firebaseConfig = { /* ...suas configs... */ };
  //   const app = initializeApp(firebaseConfig);
  //   const db = getFirestore(app);

  //   const q = query(collection(db, "detections"), orderBy("timestamp", "desc"));
  //   const unsubscribe = onSnapshot(q, (querySnapshot) => {
  //     const fetchedDetections: any[] = [];
  //     querySnapshot.forEach((doc) => {
  //       fetchedDetections.push(doc.data());
  //     });

  //     // Atualize seus estados aqui com os dados do Firebase
  //     setTotalDetections(fetchedDetections.length);
  //     setLatestDetections(fetchedDetections.slice(0, 5)); // Exemplo: últimas 5 detecções
  //     // Calcule facesPerHour, idade média, humor predominante, etc. a partir de fetchedDetections
  //   });

  //   return () => unsubscribe(); // Limpeza do listener
  // }, []);

  return (
    <div className="min-h-screen bg-black text-white p-6">
      <div className="grid grid-cols-1 lg:grid-cols-[400px_1fr] gap-8">
        {/* Left Sidebar - Adaptado para "Dashboard Info" */}
        <div className="space-y-8">
          {/* Header da Dashboard */}
          <div className="flex items-center gap-4">
            <Image src="/face-scan-square.svg" alt="Dashboard Icon" width={60} height={60} className="rounded-full" />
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
                <p className="text-gray-400 text-sm">Rostos por Hora</p>
                <h3 className="text-3xl font-bold">{facesPerHour}</h3>
              </div>
              {/* Adicione mais indicadores aqui, como: */}
              {/* <div className="bg-gray-900 rounded-lg p-4">
                <p className="text-gray-400 text-sm">Idade Média</p>
                <h3 className="text-3xl font-bold">30</h3>
              </div>
              <div className="bg-gray-900 rounded-lg p-4">
                <p className="text-gray-400 text-sm">Humor Predominante</p>
                <h3 className="text-3xl font-bold">Feliz 😊</h3>
              </div> */}
            </div>

            {/* Últimas Detecções */}
            <div className="bg-gray-900 rounded-lg p-4">
              <h3 className="text-xl font-mono mb-2">Últimas Detecções</h3>
              <ul className="text-gray-400 text-sm space-y-1">
                {latestDetections.length > 0 ? (
                  latestDetections.map((detection, index) => (
                    <li key={index}>
                      {detection.timestamp} - Gênero: {detection.gender}, Idade: {Math.round(detection.age)}, Distância: {detection.distance?.toFixed(2)}m
                      {/* Você pode adicionar um ícone de humor aqui também */}
                    </li>
                  ))
                ) : (
                  <li>Nenhuma detecção recente.</li>
                )}
              </ul>
            </div>
          </div>

          {/* Campo para Respostas Técnicas */}
          <section className="bg-gray-900 rounded-xl p-6">
            <h2 className="text-2xl font-mono mb-4">Respostas Técnicas</h2>
            <div className="bg-gray-800 p-4 rounded-md min-h-[150px] text-gray-300 whitespace-pre-wrap">
              {technicalAnswers || "As respostas para as perguntas técnicas aparecerão aqui."}
            </div>
            {/* Você pode ter um botão para "Salvar Respostas" ou apenas exibi-las */}
          </section>

          {/* Social Links e Copyright (manter ou remover conforme necessidade) */}
          <div className="space-y-4">
            <div className="flex gap-4">
              <Button variant="ghost" size="icon" asChild>
                <Link href="#">
                  <Twitter className="w-5 h-5" />
                </Link>
              </Button>
              <Button variant="ghost" size="icon" asChild>
                <Link href="#">
                  <Linkedin className="w-5 h-5" />
                </Link>
              </Button>
              <Button variant="ghost" size="icon" asChild>
                <Link href="#">
                  <Youtube className="w-5 h-5" />
                </Link>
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

        {/* Right Content - Adaptado para "Câmera e Detecções" */}
        <div className="space-y-8">
          {/* Título da Seção de Vídeo */}
          <h2 className="text-2xl font-mono">Câmera e Detecções em Tempo Real</h2>

          {/* Espaço para Vídeo em Tempo Real (Webcam) e Canvas */}
          <div className="relative w-full aspect-video bg-gray-900 rounded-lg overflow-hidden flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              muted
              width="100%"
              height="100%"
              style={{ objectFit: "contain", transform: "scaleX(-1)" }} // Espelha o vídeo para que pareça um espelho
              className="absolute inset-0 z-10"
            />
            <canvas
              ref={canvasRef}
              className="absolute inset-0 z-20"
            />
            {/* Mensagem de fallback se a câmera não carregar */}
            {!videoRef.current?.srcObject && (
              <p className="text-gray-500 z-0">Aguardando acesso à webcam...</p>
            )}
          </div>

          {/* Placeholder para outros gráficos ou informações de detecção se necessário */}
          <section className="bg-gray-900 rounded-xl p-6">
            <h2 className="text-2xl font-mono mb-4">Gráficos de Fluxo</h2>
            <div className="h-64 flex items-center justify-center text-gray-500">
              {/* Aqui você pode renderizar gráficos com bibliotecas como Recharts ou Chart.js */}
              <span>Gráfico de fluxo de pessoas (ex: por hora do dia)</span>
            </div>
          </section>

          {/* Seções "Contato" e "Happy Clients" removidas ou adaptadas se julgar útil */}
          {/* <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="relative overflow-hidden rounded-xl bg-gradient-to-br from-gray-900 to-gray-800 p-6">
              <h2 className="text-2xl font-mono mb-4">Informações de Contato</h2>
              <Button variant="ghost" size="icon" className="absolute right-4 top-4">
                <span className="sr-only">Contact me</span>→
              </Button>
            </section>

            <section className="bg-gray-900 rounded-xl p-6">
              <h3 className="text-4xl font-bold mb-4">Relatórios</h3>
              <p className="text-gray-400">Gerar relatórios de fluxo</p>
              <Button className="mt-4">Gerar</Button>
            </section>
          </div> */}
        </div>
      </div>
    </div>
  );
}