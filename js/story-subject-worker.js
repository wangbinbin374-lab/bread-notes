self.onmessage=async ({data:photo})=>{
  try{
    const {removeBackground}=await import('https://esm.sh/@imgly/background-removal@1.7.0?bundle');
    const blob=await removeBackground(photo,{
      model:'isnet_quint8',
      device:'cpu',
      proxyToWorker:false,
      publicPath:'https://staticimgly.com/@imgly/background-removal-data/1.7.0/dist/',
      output:{format:'image/x-rgba8'}
    });
    self.postMessage({blob});
  }catch{
    self.postMessage({failed:true});
  }
};
