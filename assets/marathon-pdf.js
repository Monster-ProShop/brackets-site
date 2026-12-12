(() => {
  const pageWidth = 792;
  const pageHeight = 612;

  function writePDF(images) {
    const encoder = new TextEncoder();
    const chunks = [];
    const offsets = [0];
    let length = 0;
    function append(value) {
      const bytes = typeof value === 'string' ? encoder.encode(value) : value;
      chunks.push(bytes);
      length += bytes.byteLength;
    }
    function object(id, contents) {
      offsets[id] = length;
      append(id + ' 0 obj\n');
      for (const part of contents) append(part);
      append('\nendobj\n');
    }

    append('%PDF-1.4\n');
    append(new Uint8Array([37, 226, 227, 207, 211, 10]));
    const pageIds = images.map((_, index) => 3 + index * 3);
    object(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
    object(2, [`<< /Type /Pages /Count ${images.length} /Kids [${pageIds.map(id => id+' 0 R').join(' ')}] >>`]);
    images.forEach((image, index) => {
      const id = pageIds[index];
      const content = `q ${pageWidth} 0 0 ${pageHeight} 0 0 cm /Image Do Q\n`;
      object(id, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}]
        /Resources << /XObject << /Image ${id+2} 0 R >> >> /Contents ${id+1} 0 R >>`]);
      object(id+1, [`<< /Length ${content.length} >>\nstream\n`, content, 'endstream']);
      object(id+2, [`<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height}
        /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.bytes.byteLength} >>\nstream\n`,
        image.bytes, '\nendstream']);
    });
    const xref = length;
    append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
    for (const offset of offsets.slice(1)) append(String(offset).padStart(10,'0')+' 00000 n \n');
    append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(chunks,{type:'application/pdf'});
  }

  async function drawPage({svg,label}, heading, page, count) {
    const bounds = svg.viewBox.baseVal;
    const image = new Image();
    const source = new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml;charset=utf-8'});
    const url = URL.createObjectURL(source);
    try {
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = pageWidth * 3;
      canvas.height = pageHeight * 3;
      const ctx = canvas.getContext('2d');
      ctx.scale(3,3);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0,0,pageWidth,pageHeight);
      ctx.fillStyle = '#0a2246';
      ctx.font = 'bold 22px Arial, sans-serif';
      ctx.fillText(heading,36,50,pageWidth-72);
      ctx.font = '16px Arial, sans-serif';
      ctx.fillText(label,36,77,pageWidth-72);
      const scale = Math.min((pageWidth-72)/bounds.width,(pageHeight-144)/bounds.height);
      const width = bounds.width * scale, height = bounds.height * scale;
      ctx.drawImage(image,(pageWidth-width)/2,100,width,height);
      ctx.font = '12px Arial, sans-serif';
      ctx.fillText(`${page} / ${count}`,36,pageHeight-36);
      const jpeg = await new Promise(resolve => canvas.toBlob(resolve,'image/jpeg',0.94));
      if (!jpeg) throw new Error('Could not render a bracket image.');
      return {width:canvas.width,height:canvas.height,bytes:new Uint8Array(await jpeg.arrayBuffer())};
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function download(brackets,heading,filename) {
    if (!brackets.length) return;
    const images = [];
    for (const [index,bracket] of brackets.entries()) {
      images.push(await drawPage(bracket,heading,index+1,brackets.length));
    }
    const url = URL.createObjectURL(writePDF(images));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  window.MarathonPDF = {download};
})();
