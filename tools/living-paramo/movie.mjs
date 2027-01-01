// A review clip streams directly into one encoder. Keep the stills and
// visibility records used to compare passes, never a folder of raw video.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {rename} from 'node:fs/promises';

export function movie(file,fps,longSurvey=false){
  // Two-minute, fixed-lens visits should scrub quickly on a phone. Keep
  // the full cadence and limit the file size on these small review takes.
  const picture=longSurvey ?
    ['-crf','19','-maxrate','3600k','-bufsize','7200k','-g',String(Math.round(fps*2))] :
    ['-crf','16'];
  const temp=file+'.partial.mp4';
  const ffmpeg=spawn('ffmpeg',['-loglevel','error','-y','-threads','1','-f','image2pipe',
    '-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0','-an','-threads','2',
    '-vf','scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p',
    '-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',
    '-c:v','libx264','-preset','fast',...picture,'-movflags','+faststart',temp],
    {stdio:['pipe','ignore','inherit']});
  const result=once(ffmpeg,'close');
  let error;
  ffmpeg.stdin.on('error',e=>{error=e;});
  return {
    async put(buffer){
      if(error)throw error;
      if(!ffmpeg.stdin.write(buffer))await once(ffmpeg.stdin,'drain');
    },
    async finish(complete){
      ffmpeg.stdin.end();
      const [code]=await result;
      if(complete){
        if(error||code!==0)throw error??Error('ffmpeg terminated with code '+code);
        await rename(temp,file);
      }
    }
  };
}
