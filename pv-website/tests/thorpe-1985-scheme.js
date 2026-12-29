// Re-implementation of Thorpe (1985) successive over-relaxation, Eqs 17-22, on his grid.
// node tests/thorpe-1985-scheme.js <case 0-4> 1.0   prints results as the iteration proceeds
function thorpe({bs,bt,btp,qs,ht,nR=50,nZ=40,Rm=3,beta=1.7,iters=12000,tol=1e-9,scale,ramp=100,report}){
 const dR=Rm/nR,dz=1/nZ,W=nZ+3,P=new Float64Array((nR+1)*W),at=(i,j)=>i*W+j+1;
 const ref=z=>{const t=ht??2;return z<t?z*z/2:t*t/2+t*(z-t)+qs*(z-t)**2/2};
 for(let i=0;i<=nR;i++)for(let j=-1;j<=nZ+1;j++)P[at(i,j)]=j<0?ref(dz):ref(j*dz);
 let it=0,rel=1;
 for(it=1;it<=iters&&rel>tol;it++){const a=Math.min(1,it/ramp);let mx=0,tot=0;
  for(let i=0;i<nR;i++){const R=i*dR,b0=a*bs(R),b1=(ht?ht+qs*(1-ht):1)+a*bt(R),tp=ht?ht+a*btp(R):99;
   for(let j=0;j<=nZ;j++){
    const c=at(i,j);P[at(i,-1)]=P[at(i,1)]-2*dz*b0;P[at(i,nZ+1)]=P[at(i,nZ-1)]+2*dz*b1;
    // PV at the point from theta there; blend when the tropopause lies within the cell
    const up=(P[c+1]-P[c])/dz,dn=(P[c]-P[c-1])/dz;let q=1;
    if(ht){if(up<=tp)q=1;else if(dn>=tp)q=qs;else{const w=(tp-dn)+(up-tp)/qs;q=(up-dn)/w}}
    const dzz=P[c+1]+P[c-1]-2*P[c];let d;
    if(i===0){const k=1+4*(P[c+W]-P[c])/(dR*dR),D=dzz/(dz*dz*q),g=k*D-1;d=Math.min(beta,1)*g/(4*Math.max(D,0)/(dR*dR)+2*Math.max(k,.1)/(q*dz*dz));}
    else{const dr=P[c+W]-P[c-W],k=Math.max(.05,1+dr/(i*dR*dR)),r=P[c+W]+P[c-W]-2*P[c]+k*k*dzz/q*(dR/dz)**2-3*dr/(2*i)-dR*dR;d=beta*r/(2*(1+k*k/q*(dR/dz)**2))}
    P[c]+=d;tot+=Math.abs(P[c]);mx=Math.max(mx,Math.abs(d))}}
  rel=mx/(tot/(nR*nZ));if(it<ramp)rel=1;
  if(report&&report.includes(it))out(it);}
 function out(n){let vs=0,vm=0;for(let j=0;j<=nZ;j++)for(let i=1;i<nR;i++){const g=(P[at(i+1,j)]-P[at(i-1,j)])/(2*dR),v=g/Math.sqrt(1+2*g/(i*dR));if(Math.abs(v)>Math.abs(vm))vm=v;if(!j&&Math.abs(v)>Math.abs(vs))vs=v}
  const phi=(P[at(0,0)]-P[at(nR,0)])*scale*scale,gE=(P[at(nR,0)]-P[at(nR-1,0)])/dR;
  let zt='';if(ht)for(let j=0;j<nZ;j++){const t0=(P[at(0,j+1)]-P[at(0,j-1)])/(2*dz),t1=(P[at(0,j+2>nZ+1?nZ+1:j+2)]-P[at(0,j)])/(2*dz),tp=ht+btp(0);if(t0<=tp&&t1>tp){zt=((j+(tp-t0)/(t1-t0))*dz).toFixed(2);break}}
  console.log('   it',n,'rel',rel.toExponential(1),'surf wind',(vs*scale).toFixed(1),'max wind',(vm*scale).toFixed(1),'dp(1.16)',(phi*1.161/100).toFixed(1),'dp(rho=1)',(phi/100).toFixed(1),'ztrop',zt)}
 out(it-1)}
const lor=R=>1/(1+(R/.5)**2),cos=R=>R<1?.5*(Math.cos(Math.PI*R)+1):0,z=()=>0;
const run=(n,o)=>{console.log(n);thorpe({bs:z,bt:z,btp:z,qs:1,...o})};

const w=+process.argv[2],beta=+(process.argv[3]||1.7),ramp=+(process.argv[4]||100);
const S={ht:.6,qs:6,scale:166.7,beta,ramp,report:[500,750,1000,1500,2000,3000,4000]};
[()=>{run('T1 paper: 11 m/s, 15 mb',{bs:R=>.4*lor(R),bt:R=>.4*lor(R),scale:100,beta,ramp,report:S.report});
run('TS1 paper: 19 m/s, tropopause .35',{bs:R=>.24*lor(R),btp:R=>-.24*lor(R),qs:3,ht:.6,scale:166.7,beta,ramp,report:S.report});
run('TS1+ paper: 12 m/s, .7',{bs:R=>.24*lor(R),btp:R=>.24*lor(R),qs:3,ht:.6,scale:166.7,beta,ramp,report:S.report});},
()=>run('15a paper -41 / 15 / 21',{...S,btp:R=>-.48*cos(R)}),()=>run('15b paper +13 / 6 / 21',{...S,btp:R=>.48*cos(R)}),
()=>run('16a paper -31 / 16',{...S,bs:R=>.2*cos(R)}),()=>run('16b paper +18 / 17',{...S,bs:R=>-.2*cos(R)})][w]();