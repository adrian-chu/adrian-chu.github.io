---
layout: default
title: The p-widths Database
---

::: {.widths-page}

# The p-widths Database

For every closed, smooth, Riemannian manifold $M$ of dimension at least 2, there is an associated non-decreasing sequence $\{\omega_p(M)\}_{p=1,2,\ldots}$ of positive real numbers. These numbers are called the **$p$-widths** of $M$. Here is the heuristic definition: Using geometric measure theory, we consider a certain space $\mathcal Z$ of “all objects in $M$ of codimension 1 without boundary”. By Almgren [\[Alm62\]](#alm62), $\mathcal Z$ is weakly homotopy equivalent to $\mathbb{RP}^{\infty}$, so its cohomology ring

$$
H^*(\mathcal Z;\mathbb Z_2)=\mathbb Z_2[\lambda].
$$

Now, a map $\Phi\colon X\to\mathcal Z$, with $X$ being any finite simplicial complex, is called a **$p$-sweepout** if $\Phi^*(\lambda^p)\ne 0$. Denoting by $\mathcal P_p$ the set of $p$-sweepouts, we define the $p$-width $\omega_p(M)$ of $M$ as

$$
\inf_{\Phi\in\mathcal P_p}\ \sup_{x\in\operatorname{dmn}(\Phi)}\operatorname{area}(\Phi(x)),
$$

where $\operatorname{dmn}(\Phi)$ denotes the domain of $\Phi$. For a precise definition of $p$-widths, see Marques–Neves [\[MN17\]](#mn17).

::: {.widths-separated}

Initiated by Marques–Neves and continued by many others, there has been a spectacular development in using *min-max theory* to construct minimal hypersurfaces. One motivating problem is the conjecture by Yau (1982) that every Riemannian 3-manifold contains infinitely many minimal surfaces. This conjecture was solved for generic metrics by Irie–Marques–Neves [\[IMN18\]](#imn18), Chodosh–Mantoulidis [\[CM20\]](#cm20), X. Zhou [\[Zho20\]](#zho20), and for all metrics by A. Song [\[Son23\]](#son23). In particular, the use of $p$-widths was instrumental. (C.–Stern [\[CS25\]](#cs25) provided a *gluing approach* to Yau’s conjecture in the generic metric setting, using Kapouleas–McGrath’s doubling theory [\[KM23\]](#km23), so that the infinitely many minimal surfaces have bounded area and unbounded genus.)

:::

::: {.widths-separated}

In the following, we record results regarding explicit values of $p$-widths. Newly added results are in [red]{.widths-new}. Comments are welcome!

:::

## Spheres

Let $S^n$ be the unit $n$-sphere.

- $\omega_1(S^2)=\omega_2(S^2)=\omega_3(S^2)=2\pi$\
  $\omega_4(S^2)=\cdots=\omega_8(S^2)=4\pi$ [\[Aie19\]](#aie19)
- $\omega_p(S^2)=2\pi\lfloor\sqrt p\rfloor$ for all $p$ [\[CM23\]](#cm23)
- $\omega_1(S^3)=\cdots=\omega_4(S^3)=4\pi$
- $\omega_5(S^3)=\cdots={}$[$\omega_8(S^3)$]{.widths-new}${}=2\pi^2$ \[[Nur16](#nur16), [Mar23](#mar23)\]
- $2\pi^2<\omega_9(S^3)<8\pi$ [\[Nur16\]](#nur16)
- [$\omega_{13}(S^3)<8\pi$]{.widths-new} [\[CL23\]](#cl23)
- $\omega_p(S^n)=\operatorname{area}(S^{n-1})$ for $n\ge 2$, $p=1$ to $n+1$

## Balls

Let $B^n$ be the unit $n$-ball.

- $\omega_1(B^2)=\omega_2(B^2)=2$\
  $\omega_3(B^2)=\omega_4(B^2)=4$ [\[Don22\]](#don22)
- [$\omega_5(B^2)>4$]{.widths-new} [\[DM22\]](#dm22)
- $\omega_1(B^3)=\omega_2(B^3)=\omega_3(B^3)=\pi$
- $\omega_6(B^3)<2\pi$ [\[Chu23\]](#chu23)
- $\omega_p(B^n)=\operatorname{area}(B^{n-1})$ for $n\ge 2$, $p=1$ to $n$

## Projective spaces

Let $\mathrm{RP}^n$ be the real projective space $S^n/\mathbb Z_2$ and $\mathrm{CP}^n$ the complex projective space $S^{2n+1}/U(1)$.

- [$\omega_p(\mathrm{RP}^2)=2\pi\lfloor 1/4+1/4\cdot(1+8p)^{1/2}\rfloor$ for all $p$]{.widths-new} [\[Mar25\]](#mar25)
- $\omega_1(\mathrm{RP}^3)=\omega_2(\mathrm{RP}^3)=\omega_3(\mathrm{RP}^3)=\pi^2$\
  $\omega_5(\mathrm{RP}^3)>\pi^2$\
  $\omega_9(\mathrm{RP}^3)\le 4\pi$ [\[BL22\]](#bl22)
- $\omega_1(\mathrm{RP}^4)=\omega_2(\mathrm{RP}^4)=8/3\cdot 1/\sqrt{3}\cdot\pi^2$\
  $\omega_1(\mathrm{RP}^5)=\omega_2(\mathrm{RP}^5)=2\pi^2$\
  $\omega_1(\mathrm{RP}^6)=\omega_2(\mathrm{RP}^6)=24/25\cdot\sqrt{3/5}\cdot\pi^3$\
  $\omega_1(\mathrm{RP}^7)=\omega_2(\mathrm{RP}^7)=\pi^4/4$ \[[Ram19](#ram19), [BL23b](#bl23b)\]
- $\omega_1(\mathrm{CP}^2)\le 3/8\cdot\sqrt{3}\cdot\pi^2$\
  $\omega_1(\mathrm{CP}^3)\le\pi^3/4$ [\[Ram19\]](#ram19)

## Lens spaces

Let $L(p,q)$ be the lens space, with $p>q$.

- $\omega_1(L(p,q))=2\pi^2/p$ [\[BL23a\]](#bl23a)

## Bibliography

- <span id="aie19"></span>[Aie19] Aiex, Nicolau Sarquis. "The width of ellipsoids." <em>Communications in Analysis and Geometry</em> 27.2 (2019): 251-285.
- <span id="alm62"></span>[Alm62] Almgren Jr, Frederick Justin. "The homotopy groups of the integral cycle groups." <em>Topology</em> 1.4 (1962): 257-299.
- <span id="bl22"></span>[BL22] Batista, Márcio, and Anderson Lima. "Min-max widths of the real projective 3-space." <em>Transactions of the American Mathematical Society</em> 375.07 (2022): 5239-5258. 
- <span id="bl23a"></span>[BL23a] Batista, Márcio, and Anderson Lima. "A short note about 1-width of Lens spaces." <em>Bulletin of Mathematical Sciences</em> 13.01 (2023): 2250005. 
- <span id="bl23b"></span>[BL23b] Batista, Márcio, and Anderson De Lima. "The first and second widths of the real projective space." <em>Proceedings of the American Mathematical Society</em> (2023). 
- <span id="cl23"></span>[CL23] Chu, Adrian Chun-Pong, and Yangyang Li. "A strong multiplicity one theorem in min-max theory." <em>arXiv preprint arXiv:</em><em>2309.07741</em> (2023).
- <span id="cm20"></span>[CM20] Otis Chodosh and Christos Mantoulidis. “Minimal surfaces and the Allen-Cahn equation on 3-manifolds: index, multiplicity, and curvature estimates”. Ann. of Math. (2) 191.1 (2020), pp. 213–328. issn: 0003-486X. [doi:10.4007/annals.2020.191.1.4](https://doi.org/10.4007/annals.2020.191.1.4)
- <span id="cm23"></span>[CM23] Chodosh, Otis, and Christos Mantoulidis. "The p-widths of a surface." <em>Publications mathématiques de l'IHÉS</em> 137.1 (2023): 245-342. 
- <span id="cs25"></span>[CS25] Adrian Chun-Pong Chu and Daniel Stern. “Minimal surface doublings and electrostatics for Schrödinger operators”. In: arXiv preprint [arXiv:2509.18630](https://arxiv.org/abs/2509.18630) (2025).
- <span id="chu23"></span>[Chu23] Chu, Adrian Chun-Pong. "A free boundary minimal surface via a 6-sweepout." <em>The Journal of Geometric Analysis</em> 33.7 (2023): 230. 
- <span id="don22"></span>[Don22] Donato, Sidney. "The first p-widths of the unit disk." <em>The Journal of Geometric Analysis</em> 32.6 (2022): 177. 
- <span id="dm22"></span>[DM22] Donato, Sidney, and Rafael Montezuma. "The first width of non-negatively curved surfaces with convex boundary." <em>arXiv preprint</em> <em>[arXiv:2211.14815](https://arxiv.org/abs/2211.14815)</em> (2022).
- <span id="imn18"></span>[IMN18] Kei Irie, Fernando Marques, and André Neves. “Density of minimal hypersurfaces for generic metrics”. In: Annals of Mathematics 187.3 (2018), pp. 963–972
- <span id="km23"></span>[KM23] Nikolaos Kapouleas and Peter McGrath. “Generalizing the Linearized Doubling approach, I: General theory and new minimal surfaces and self-shrinkers”. In: Cambridge Journal of Mathematics 11.2 (2023), pp. 299-439.
- <span id="mar25"></span>[Mar25] Marx-Kuo, Jared. "The p-widths of $\mathrm{RP}^2$." arXiv preprint [arXiv:2501.13311](https://arxiv.org/abs/2501.13311) (2025).
- <span id="mn14"></span>[MN14] Marques, Fernando C., and André Neves. "Min-max theory and the Willmore conjecture." <em>Annals of Mathematics</em> (2014): 683-782.
- <span id="mn17"></span>[MN17] Marques, Fernando C., and André Neves. "Morse index and multiplicity of min-max minimal hypersurfaces." <em>Cambridge Journal of Mathematics</em> 4.4 (2016): 463-511.
- <span id="mar23"></span>[Mar23] Marques, Fernando C., <em>personal communication</em>.
- <span id="nur16"></span>[Nur16] Nurser, Charles Arthur George. Low min-max widths of the round three-sphere. Diss. Imperial College London, 2016. 
- <span id="ram19"></span>[Ram19] Ramírez-Luna, Alejandra. "Compact minimal hypersurfaces of index one and the width of real projective spaces." <em>arXiv preprint [arXiv:1902.08221](https://arxiv.org/abs/1902.08221)</em> (2019).
- <span id="son23"></span>[Son18] Antoine Song. “Existence of infinitely many minimal hypersurfaces in closed manifolds”. In: Annals of Mathematics 197.3 (2023), pp. 859–895. [doi:10.4007/annals.2023.197.3.1](https://doi.org/10.4007/annals.2023.197.3.1).
- <span id="yau82"></span>[Yau82] Shing-Tung Yau. Seminar in Differential Geometry, Problem Section. pages 669-706, Annals of Mathematics Studies (1982): 102, Princeton University Press, Princeton, N.J.
- <span id="zho20"></span>[Zho20] Xin Zhou. “On the multiplicity one conjecture in min-max theory”. Annals of Mathematics 192.3 (2020), pp. 767–820.

:::
