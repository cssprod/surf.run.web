// Bit-exact cos for the sim. JavaScript engines compute Math.cos with fdlibm
// (V8: src/base/ieee754.cc), which is not always correctly rounded; .NET and
// IL2CPP call the platform libm, which differs by OS and CPU. A port of fdlibm's
// cos gives the same bits as the web build on every platform. Never call
// Math.Cos in the sim.
//
// Derived from FreeBSD msun / fdlibm 5.3:
// Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
// Developed at SunPro, a Sun Microsystems, Inc. business.
// Permission to use, copy, modify, and distribute this software is freely
// granted, provided that this notice is preserved.
using System;

namespace SurfRun.Sim
{
    public static class Fdlibm
    {
        private const double One = 1.0, Half = 0.5;

        private const double C1 = 4.16666666666666019037e-02;
        private const double C2 = -1.38888888888741095749e-03;
        private const double C3 = 2.48015872894767294178e-05;
        private const double C4 = -2.75573143513906633035e-07;
        private const double C5 = 2.08757232129817482790e-09;
        private const double C6 = -1.13596475577881948265e-11;

        private const double S1 = -1.66666666666666324348e-01;
        private const double S2 = 8.33333333332248946124e-03;
        private const double S3 = -1.98412698298579493134e-04;
        private const double S4 = 2.75573137070700676789e-06;
        private const double S5 = -2.50507602534068634195e-08;
        private const double S6 = 1.58969099521155010221e-10;

        private const double InvPio2 = 6.36619772367581382433e-01;
        private const double Pio2_1 = 1.57079632673412561417e+00;
        private const double Pio2_1t = 6.07710050650619224932e-11;
        private const double Pio2_2 = 6.07710050630396597660e-11;
        private const double Pio2_2t = 2.02226624879595063154e-21;
        private const double Pio2_3 = 2.02226624871116645580e-21;
        private const double Pio2_3t = 8.47842766036889956997e-32;

        private static readonly int[] Npio2Hw =
        {
            0x3FF921FB, 0x400921FB, 0x4012D97C, 0x401921FB, 0x401F6A7A, 0x4022D97C, 0x4025FDBB, 0x402921FB,
            0x402C463A, 0x402F6A7A, 0x4031475C, 0x4032D97C, 0x40346B9C, 0x4035FDBB, 0x40378FDB, 0x403921FB,
            0x403AB41B, 0x403C463A, 0x403DD85A, 0x403F6A7A, 0x40407E4C, 0x4041475C, 0x4042106C, 0x4042D97C,
            0x4043A28C, 0x40446B9C, 0x404534AC, 0x4045FDBB, 0x4046C6CB, 0x40478FDB, 0x404858EB, 0x404921FB,
        };

        private static int High(double x) => (int)(BitConverter.DoubleToInt64Bits(x) >> 32);

        private static double KernelCos(double x, double y)
        {
            int ix = High(x) & 0x7FFFFFFF;
            if (ix < 0x3E400000 && (int)x == 0) return One; // |x| < 2^-27
            double z = x * x;
            double r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
            if (ix < 0x3FD33333) return One - (Half * z - (z * r - x * y)); // |x| < 0.3
            double qx = ix > 0x3FE90000 ? 0.28125 : BitConverter.Int64BitsToDouble((long)(ix - 0x00200000) << 32);
            double hz = Half * z - qx;
            double a = One - qx;
            return a - (hz - (z * r - x * y));
        }

        private static double KernelSin(double x, double y, int iy)
        {
            int ix = High(x) & 0x7FFFFFFF;
            if (ix < 0x3E400000 && (int)x == 0) return x;
            double z = x * x;
            double v = z * x;
            double r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
            if (iy == 0) return x + v * (S1 + z * r);
            return x - ((z * (Half * y - v * r) - y) - v * S1);
        }

        /// <summary>Returns n with x = n*pi/2 + y0 + y1, or int.MinValue if |x| is too large for this port.</summary>
        private static int RemPio2(double x, out double y0, out double y1)
        {
            int hx = High(x);
            int ix = hx & 0x7FFFFFFF;
            double z;
            if (ix < 0x4002D97C) // |x| < 3pi/4: n = +-1
            {
                if (hx > 0)
                {
                    z = x - Pio2_1;
                    if (ix != 0x3FF921FB) { y0 = z - Pio2_1t; y1 = (z - y0) - Pio2_1t; }
                    else { z -= Pio2_2; y0 = z - Pio2_2t; y1 = (z - y0) - Pio2_2t; }
                    return 1;
                }
                z = x + Pio2_1;
                if (ix != 0x3FF921FB) { y0 = z + Pio2_1t; y1 = (z - y0) + Pio2_1t; }
                else { z += Pio2_2; y0 = z + Pio2_2t; y1 = (z - y0) + Pio2_2t; }
                return -1;
            }
            if (ix <= 0x413921FB) // |x| <= 2^19 * pi/2
            {
                double t = Math.Abs(x);
                int n = (int)(t * InvPio2 + Half);
                double fn = n;
                double r = t - fn * Pio2_1;
                double w = fn * Pio2_1t;
                if (n < 32 && ix != Npio2Hw[n - 1])
                {
                    y0 = r - w;
                }
                else
                {
                    int j = ix >> 20;
                    y0 = r - w;
                    int i = j - ((High(y0) >> 20) & 0x7FF);
                    if (i > 16)
                    {
                        t = r;
                        w = fn * Pio2_2;
                        r = t - w;
                        w = fn * Pio2_2t - ((t - r) - w);
                        y0 = r - w;
                        i = j - ((High(y0) >> 20) & 0x7FF);
                        if (i > 49)
                        {
                            t = r;
                            w = fn * Pio2_3;
                            r = t - w;
                            w = fn * Pio2_3t - ((t - r) - w);
                            y0 = r - w;
                        }
                    }
                }
                y1 = (r - y0) - w;
                if (hx < 0) { y0 = -y0; y1 = -y1; return -n; }
                return n;
            }
            y0 = y1 = 0;
            return int.MinValue;
        }

        /// <summary>fdlibm cos: the same bits as JavaScript's Math.cos for |x| up to 2^19 * pi/2.</summary>
        public static double Cos(double x)
        {
            int ix = High(x) & 0x7FFFFFFF;
            if (ix <= 0x3FE921FB) return KernelCos(x, 0.0); // |x| <= pi/4
            if (ix >= 0x7FF00000) return x - x; // NaN or infinity
            int n = RemPio2(x, out double y0, out double y1);
            if (n == int.MinValue)
                throw new ArgumentOutOfRangeException(nameof(x), "Fdlibm.Cos supports |x| <= 2^19 * pi/2; the sim never needs more");
            switch (n & 3)
            {
                case 0: return KernelCos(y0, y1);
                case 1: return -KernelSin(y0, y1, 1);
                case 2: return -KernelCos(y0, y1);
                default: return KernelSin(y0, y1, 1);
            }
        }
    }
}
